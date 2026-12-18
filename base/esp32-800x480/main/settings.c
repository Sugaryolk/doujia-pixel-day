#include "settings.h"
#include "cJSON.h"
#include <math.h>
#include <string.h>

static bool valid(const settings_t *s)
{
    size_t pass = strnlen(s->password, sizeof(s->password));
    return s->version == 1 && s->utc_minutes >= -720 && s->utc_minutes <= 840
        && s->latitude_e2 >= -9000 && s->latitude_e2 <= 9000
        && s->longitude_e2 >= -18000 && s->longitude_e2 <= 18000
        && s->weather <= 1 && (!s->weather || s->ssid[0])
        && !s->ssid[32] && pass < 64 && (!s->ssid[0] ? !pass : pass >= 8);
}

static bool integer(const cJSON *v, double lo, double hi)
{
    return cJSON_IsNumber(v) && v->valuedouble >= lo && v->valuedouble <= hi
        && trunc(v->valuedouble) == v->valuedouble;
}

change_t settings_decode(const char *json, settings_t *next, time_t *utc)
{
    if (strstr(json, "\\u0000")) return BAD_REQUEST;
    cJSON *root = cJSON_ParseWithOpts(json, NULL, true);
    const cJSON *op = cJSON_GetObjectItemCaseSensitive(root,"op");
    const cJSON *zone = cJSON_GetObjectItemCaseSensitive(root,"offset");
    const cJSON *stamp = cJSON_GetObjectItemCaseSensitive(root,"utc");
    const cJSON *ssid = cJSON_GetObjectItemCaseSensitive(root,"ssid");
    cJSON *pass = cJSON_GetObjectItemCaseSensitive(root,"password");
    const cJSON *lat = cJSON_GetObjectItemCaseSensitive(root,"lat_e2");
    const cJSON *lon = cJSON_GetObjectItemCaseSensitive(root,"lon_e2");
    change_t result = BAD_REQUEST;
    settings_t s = *next;
    if (!cJSON_IsString(op)) goto done;
    if (!strcmp(op->valuestring,"forget")) {
        s=(settings_t){.version=1};
        result=RESET_SETTINGS;
    } else if (!strcmp(op->valuestring,"time")) {
        if (!integer(stamp,1704067200,4102444800) || !integer(zone,-720,840)) goto done;
        s.utc_minutes=zone->valueint;
        *utc=(time_t)stamp->valuedouble;
        result=SYNC_CLOCK;
    } else if (!strcmp(op->valuestring,"wifi")) {
        if (!cJSON_IsString(ssid) || !cJSON_IsString(pass) || !integer(zone,-720,840)) goto done;
        size_t a=strlen(ssid->valuestring), b=strlen(pass->valuestring);
        if (!a || a>32 || b<8 || b>63) goto done;
        memset(s.ssid,0,sizeof(s.ssid));
        memset(s.password,0,sizeof(s.password));
        memcpy(s.ssid,ssid->valuestring,a);
        memcpy(s.password,pass->valuestring,b);
        s.utc_minutes=zone->valueint;
        result=UPDATE;
    } else if (!strcmp(op->valuestring,"location")) {
        if (!s.ssid[0] || !integer(lat,-9000,9000) || !integer(lon,-18000,18000)
            || !integer(zone,-720,840)) goto done;
        s.latitude_e2=lat->valueint;
        s.longitude_e2=lon->valueint;
        s.utc_minutes=zone->valueint;
        s.weather=1;
        result=UPDATE;
    } else if (!strcmp(op->valuestring,"off")) {
        s.latitude_e2=s.longitude_e2=s.weather=0;
        result=UPDATE;
    }
    if (result!=BAD_REQUEST && valid(&s)) *next=s;
    else result=BAD_REQUEST;
done:
    if (cJSON_IsString(pass)) memset(pass->valuestring,0,strlen(pass->valuestring));
    cJSON_Delete(root);
    return result;
}

#ifdef ESP_PLATFORM
#include "nvs.h"
#include "nvs_flash.h"

esp_err_t settings_load(settings_t *settings)
{
    // Never erase an existing partition to recover settings.
    *settings=(settings_t){.version=1};
    esp_err_t err=nvs_flash_init();
    if (err!=ESP_OK) return err;
    nvs_handle_t nvs;
    err=nvs_open("doujia",NVS_READONLY,&nvs);
    if (err==ESP_ERR_NVS_NOT_FOUND) return ESP_OK;
    if (err!=ESP_OK) return err;
    settings_t candidate;
    size_t len=sizeof(candidate);
    err=nvs_get_blob(nvs,"config",&candidate,&len);
    nvs_close(nvs);
    if (err==ESP_ERR_NVS_NOT_FOUND) return ESP_OK;
    if (err!=ESP_OK) return err;
    if (len!=sizeof(candidate) || !valid(&candidate)) return ESP_ERR_INVALID_STATE;
    *settings=candidate;
    return ESP_OK;
}

esp_err_t settings_save(const settings_t *settings)
{
    nvs_handle_t nvs;
    esp_err_t err=nvs_open("doujia",NVS_READWRITE,&nvs);
    if (err!=ESP_OK) return err;
    err=settings ? nvs_set_blob(nvs,"config",settings,sizeof(*settings)) : nvs_erase_key(nvs,"config");
    if (!settings && err==ESP_ERR_NVS_NOT_FOUND) err=ESP_OK;
    if (err==ESP_OK) err=nvs_commit(nvs);
    nvs_close(nvs);
    return err;
}
#endif

