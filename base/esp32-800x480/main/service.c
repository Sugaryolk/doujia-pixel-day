#include "service.h"
#include "settings.h"
#include "driver/uart.h"
#include "esp_crt_bundle.h"
#include "esp_event.h"
#include "esp_heap_caps.h"
#include "esp_http_client.h"
#include "esp_netif.h"
#include "esp_netif_sntp.h"
#include "esp_system.h"
#include "esp_timer.h"
#include "esp_wifi.h"
#include "freertos/FreeRTOS.h"
#include "freertos/event_groups.h"
#include "freertos/task.h"
#include "freertos/semphr.h"
#include <stdlib.h>
#include <stdio.h>
#include <string.h>
#include <sys/time.h>

#define PORT UART_NUM_0
#define ONLINE BIT0
#define MAX_BODY 16384
static settings_t config;
static forecast_t forecast;
static int offset;
static EventGroupHandle_t events;
static SemaphoreHandle_t parser;
static portMUX_TYPE state_lock = portMUX_INITIALIZER_UNLOCKED;

int service_snapshot(forecast_t *copy)
{
    portENTER_CRITICAL(&state_lock);
    *copy=forecast;
    int minutes=offset;
    portEXIT_CRITICAL(&state_lock);
    return minutes;
}

static void reply(const char *status)
{
    printf("DJ1 %s\n", status);
    fflush(stdout);
}

static void handle_line(const char *line)
{
    if (!strcmp(line,"DJ1 HELLO")) {
        reply("DOUJIA-ESP32");
        return;
    }
    if (!strncmp(line,"DJ1 WX ",7)) {
        forecast_t fresh;
        time_t now=time(NULL);
        if (now<1704067200) { reply("TIME_REQUIRED"); return; }
        xSemaphoreTake(parser,portMAX_DELAY);
        bool valid=forecast_parse(line+7,now,&fresh);
        xSemaphoreGive(parser);
        if (!valid) { reply("INVALID"); return; }
        int i=forecast_slot(&fresh,now);
        if (i<0) { reply("INVALID"); return; }
        portENTER_CRITICAL(&state_lock);
        forecast=fresh;
        portEXIT_CRITICAL(&state_lock);
        printf("DJ1 WEATHER_OK %d %d %d\n",fresh.count,fresh.code[i],fresh.temp[i]);
        fflush(stdout);
        return;
    }
    if (strlen(line)>=512 || strncmp(line,"DJ1 ",4)) return;
    time_t stamp=0;
    settings_t next=config;
    xSemaphoreTake(parser,portMAX_DELAY);
    change_t op=settings_decode(line+4,&next,&stamp);
    xSemaphoreGive(parser);
    if (op==BAD_REQUEST) { reply("INVALID"); return; }
    if (op!=SYNC_CLOCK || next.utc_minutes!=config.utc_minutes) {
        if (settings_save(op==RESET_SETTINGS?NULL:&next)!=ESP_OK) {
            reply("STORE_ERROR");
            return;
        }
    }
    if (op==SYNC_CLOCK) {
        config.utc_minutes=next.utc_minutes;
        portENTER_CRITICAL(&state_lock);
        offset=next.utc_minutes;
        portEXIT_CRITICAL(&state_lock);
        struct timeval tv={.tv_sec=stamp};
        reply(settimeofday(&tv,NULL)==0?"OK":"TIME_ERROR");
    } else {
        reply("RESTART");
        vTaskDelay(pdMS_TO_TICKS(400));
        esp_restart();
    }
}

static void config_task(void *ignored)
{
    static char line[4096];
    size_t len=0;
    bool bad=false;
    for (;;) {
        uint8_t c;
        if (uart_read_bytes(PORT,&c,1,pdMS_TO_TICKS(1500))!=1) {
            if (len) memset(line,0,len);
            bad=false; len=0;
            continue;
        }
        if (c=='\r') continue;
        if (c=='\n') {
            line[len]=0;
            if (!bad) handle_line(line);
            memset(line,0,len);
            len=0; bad=false;
        } else if (len<sizeof(line)-1 && c>=32) {
            line[len++]=(char)c;
        } else bad=true;
    }
}

static void network_event(void *arg, esp_event_base_t base, int32_t id, void *data)
{
    if (base==IP_EVENT && id==IP_EVENT_STA_GOT_IP) xEventGroupSetBits(events,ONLINE);
    if (base==WIFI_EVENT && id==WIFI_EVENT_STA_DISCONNECTED) xEventGroupClearBits(events,ONLINE);
}

typedef struct { char *data; size_t len; bool overflow; } body_t;
static esp_err_t receive(esp_http_client_event_t *event)
{
    body_t *body=event->user_data;
    if (event->event_id==HTTP_EVENT_ON_DATA && event->data_len>0) {
        if ((size_t)event->data_len >= MAX_BODY-body->len || memchr(event->data,0,event->data_len)) {
            body->overflow=true;
            return ESP_FAIL;
        }
        memcpy(body->data+body->len,event->data,event->data_len);
        body->len+=event->data_len;
    }
    return ESP_OK;
}

static bool download(void)
{
    char url[320];
    int n=snprintf(url,sizeof(url),
        "https://api.open-meteo.com/v1/forecast?latitude=%.2f&longitude=%.2f"
        "&hourly=weather_code,temperature_2m,is_day&timeformat=unixtime"
        "&temperature_unit=celsius&timezone=GMT&past_days=1&forecast_days=3",
        config.latitude_e2/100.0,config.longitude_e2/100.0);
    if (n<=0 || n>=sizeof(url)) return false;
    body_t body={.data=heap_caps_malloc(MAX_BODY,MALLOC_CAP_SPIRAM|MALLOC_CAP_8BIT)};
    if (!body.data) return false;
    esp_http_client_config_t http={
        .url=url,.crt_bundle_attach=esp_crt_bundle_attach,.disable_auto_redirect=true,
        .event_handler=receive,.user_data=&body,.timeout_ms=12000,
    };
    esp_http_client_handle_t client=esp_http_client_init(&http);
    bool valid=false;
    if (client && esp_http_client_perform(client)==ESP_OK
        && esp_http_client_get_status_code(client)==200 && !body.overflow && body.len) {
        forecast_t fresh;
        body.data[body.len]=0;
        xSemaphoreTake(parser,portMAX_DELAY);
        valid=forecast_parse(body.data,time(NULL),&fresh);
        xSemaphoreGive(parser);
        if (valid) {
            portENTER_CRITICAL(&state_lock);
            forecast=fresh;
            portEXIT_CRITICAL(&state_lock);
        }
    }
    if (client) esp_http_client_cleanup(client);
    free(body.data);
    return valid;
}

static void network_task(void *ignored)
{
    bool sync_started=false;
    int64_t next=0;
    for (;;) {
        if (!(xEventGroupGetBits(events)&ONLINE)) {
            esp_wifi_connect();
            xEventGroupWaitBits(events,ONLINE,pdFALSE,pdTRUE,pdMS_TO_TICKS(30000));
        } else if (!sync_started) {
            sync_started=esp_netif_sntp_start()==ESP_OK;
        } else if (config.weather && time(NULL)>=1704067200 && esp_timer_get_time()>=next) {
            bool ok=download();
            next=esp_timer_get_time()+(ok?1800LL:900LL)*1000000;
            puts(ok?"DJ1 FORECAST_OK":"DJ1 FORECAST_UNAVAILABLE");
        }
        vTaskDelay(pdMS_TO_TICKS(3000));
    }
}

esp_err_t service_start(void)
{
    esp_err_t err=settings_load(&config);
    if (err!=ESP_OK) return err;
    portENTER_CRITICAL(&state_lock);
    offset=config.utc_minutes;
    portEXIT_CRITICAL(&state_lock);
    parser=xSemaphoreCreateMutex();
    if (!parser) return ESP_ERR_NO_MEM;
    err=uart_driver_install(PORT,4096,0,0,NULL,0);
    if (err!=ESP_OK) return err;
    if (xTaskCreate(config_task,"setup",10240,NULL,3,NULL)!=pdPASS) return ESP_ERR_NO_MEM;
    if (!config.ssid[0]) return ESP_OK;
    events=xEventGroupCreate();
    if (!events) return ESP_ERR_NO_MEM;
    wifi_init_config_t init=WIFI_INIT_CONFIG_DEFAULT();
    init.nvs_enable=0;
    if ((err=esp_netif_init())!=ESP_OK || (err=esp_event_loop_create_default())!=ESP_OK) return err;
    if (!esp_netif_create_default_wifi_sta()) return ESP_ERR_NO_MEM;
    wifi_config_t station={0};
    memcpy(station.sta.ssid,config.ssid,strlen(config.ssid));
    memcpy(station.sta.password,config.password,strlen(config.password));
    station.sta.threshold.authmode=WIFI_AUTH_WPA2_PSK;
    station.sta.pmf_cfg.capable=true;
    if ((err=esp_wifi_init(&init))!=ESP_OK ||
        (err=esp_wifi_set_storage(WIFI_STORAGE_RAM))!=ESP_OK ||
        (err=esp_event_handler_register(WIFI_EVENT,WIFI_EVENT_STA_DISCONNECTED,network_event,NULL))!=ESP_OK ||
        (err=esp_event_handler_register(IP_EVENT,IP_EVENT_STA_GOT_IP,network_event,NULL))!=ESP_OK ||
        (err=esp_wifi_set_mode(WIFI_MODE_STA))!=ESP_OK ||
        (err=esp_wifi_set_config(WIFI_IF_STA,&station))!=ESP_OK ||
        (err=esp_wifi_start())!=ESP_OK) return err;
    esp_sntp_config_t sntp=ESP_NETIF_SNTP_DEFAULT_CONFIG("pool.ntp.org");
    sntp.start=false;
    if ((err=esp_netif_sntp_init(&sntp))!=ESP_OK) return err;
    if (xTaskCreate(network_task,"forecast",10240,NULL,3,NULL)!=pdPASS) return ESP_ERR_NO_MEM;
    return ESP_OK;
}


