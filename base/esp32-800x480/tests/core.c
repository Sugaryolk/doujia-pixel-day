// Host-only test. Link the cJSON sources from ESP-IDF and the two parsers.
#include "forecast.h"
#include "settings.h"
#include "cJSON.h"
#include <assert.h>
#include <stdio.h>
#include <string.h>

static const time_t start = 1767225600; // synthetic UTC day
static cJSON *fixture(void)
{
    cJSON *root=cJSON_CreateObject();
    cJSON *h=cJSON_AddObjectToObject(root,"hourly");
    const char *keys[]={"time","temperature_2m","weather_code","is_day"};
    for (int i=0;i<4;++i) {
        cJSON *array=cJSON_AddArrayToObject(h,keys[i]);
        for (int j=0;j<96;++j) {
            double v[]={start+3600*j, -2.5+j/4., j==42 ? 61 : 1, j%24>=6&&j%24<18};
            cJSON_AddItemToArray(array,cJSON_CreateNumber(v[i]));
        }
    }
    return root;
}
static bool parse(cJSON *root,forecast_t *out)
{
    char *text=cJSON_PrintUnformatted(root);
    bool ok=forecast_parse(text,start+90000,out);
    cJSON_free(text);
    return ok;
}
static void check_weather(void)
{
    cJSON *root=fixture(), *hours=cJSON_GetObjectItem(root,"hourly");
    forecast_t f={0};
    assert(parse(root,&f));
    assert(f.count==96 && f.temp[0]==-3 && f.code[42]==61 && f.day[36]==1);
    assert(forecast_slot(&f,start-1)==-1);
    assert(forecast_slot(&f,start+95*3600+3599)==95);
    assert(forecast_slot(&f,start+96*3600)==-1);
    assert(forecast_slot(&f,start+86400-8*3600)==16);
    assert(forecast_slot(&f,start+86400+12*3600-19800+45*60)==31);
    assert(!forecast_parse("{}",start,&f) && !forecast_parse("bad",start,&f));
    char *text=cJSON_PrintUnformatted(root);
    assert(!forecast_parse(text,start+96*3600,&f));
    cJSON_free(text);
    cJSON *codes=cJSON_GetObjectItem(hours,"weather_code");
    cJSON_ReplaceItemInArray(codes,42,cJSON_CreateNull());
    assert(!parse(root,&f) && f.code[42]==61);
    cJSON_ReplaceItemInArray(codes,42,cJSON_CreateNumber(120));
    assert(!parse(root,&f));
    cJSON_ReplaceItemInArray(codes,42,cJSON_CreateNumber(61));
    cJSON_ReplaceItemInArray(cJSON_GetObjectItem(hours,"time"),3,cJSON_CreateNumber(start));
    assert(!parse(root,&f));
    cJSON_Delete(root);
    root=fixture();
    cJSON_DeleteItemFromArray(cJSON_GetObjectItem(cJSON_GetObjectItem(root,"hourly"),"is_day"),0);
    assert(!parse(root,&f));
    cJSON_Delete(root);
}
static void check_settings(void)
{
    settings_t s={.version=1};
    time_t ts=0;
    #define DECODE(str) settings_decode((str),&s,&ts)
    const char *location="{\"op\":\"location\",\"lat_e2\":-9000,\"lon_e2\":18000,\"offset\":840}";
    assert(DECODE(location)==BAD_REQUEST);
    assert(DECODE("{\"op\":\"time\",\"offset\":-720,\"utc\":1767225600}")==SYNC_CLOCK);
    assert(ts==start && s.utc_minutes==-720);
    assert(DECODE("{\"op\":\"wifi\",\"ssid\":\"test\",\"password\":\"tiny\",\"offset\":0}")==BAD_REQUEST);
    assert(DECODE("{\"op\":\"wifi\",\"ssid\":\"lab\",\"password\":\"example-only\",\"offset\":0}")==UPDATE);
    assert(s.ssid[0] && !s.weather);
    assert(DECODE(location)==UPDATE && s.weather && s.latitude_e2==-9000 && s.utc_minutes==840);
    assert(DECODE("{\"op\":\"location\",\"lat_e2\":9001,\"lon_e2\":0,\"offset\":0}")==BAD_REQUEST);
    assert(s.latitude_e2==-9000);
    assert(DECODE("{\"op\":\"time\",\"offset\":841,\"utc\":1767225600}")==BAD_REQUEST);
    assert(DECODE("{\"op\":\"off\"}")==UPDATE && s.weather==0 && s.longitude_e2==0 && s.ssid[0]);
    assert(DECODE("{\"op\":\"forget\"}")==RESET_SETTINGS && !s.ssid[0] && !s.password[0]);
    assert(DECODE("{\"op\":\"forget\"}x")==BAD_REQUEST);
}
int main(void)
{
    check_settings();
    check_weather();
    puts("PASS settings and forecast");
    return 0;
}

