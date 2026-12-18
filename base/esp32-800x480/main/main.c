#include "maru_home.h"
#include "service.h"
#include "bsp/bsp_uedx80480043_wb_a.h"
#include "esp_lcd_panel_rgb.h"
#include "esp_timer.h"
#include "esp_log.h"
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#include <stdlib.h>
#include <stdio.h>

// Keep RGB and GDMA interrupts on the other core from the UI task.
static void display_task(void *caller)
{
    bsp_display_config_t cfg = BSP_DISPLAY_DEFAULT_CONFIG();
    cfg.tear_avoid_mode = ESP_LV_ADAPTER_TEAR_AVOID_MODE_DOUBLE_DIRECT;
    bool ready = bsp_display_start_with_config(&cfg) != NULL;
    if (ready) {
        ESP_ERROR_CHECK(esp_lcd_rgb_panel_set_pclk(bsp_display_get_panel(), 13000000));
    }
    xTaskNotify((TaskHandle_t)caller, ready ? 1 : 0, eSetValueWithOverwrite);
    vTaskDelete(NULL);
}

static bool paused;
static lv_obj_t *demo;

static void touch(lv_event_t *event)
{
    static lv_point_t origin;
    static bool active;
    static int travel;
    static int64_t since;
    lv_event_code_t code = lv_event_get_code(event);
    if (code == LV_EVENT_PRESS_LOST) {
        if (active) maru_home_release();
        active = false;
        return;
    }
    lv_indev_t *indev = lv_indev_active();
    if (!indev) return;
    lv_point_t p;
    lv_indev_get_point(indev, &p);
    if (code == LV_EVENT_PRESSED) {
        origin = p;
        travel = 0;
        since = esp_timer_get_time();
        active = maru_home_grab(p.x, p.y);
    } else if (active) {
        travel = LV_MAX(travel, LV_MAX(abs(p.x-origin.x), abs(p.y-origin.y)));
        maru_home_drag(p);
        if (code == LV_EVENT_RELEASED) {
            active = false;
            bool browsed = maru_home_release();
            if (!browsed && travel < 8) {
                if (esp_timer_get_time() - since >= 600000) paused = !paused;
                else { paused = false; maru_home_tap(); }
            }
        }
    }
}

static void tick(lv_timer_t *timer)
{
    static time_t last = -1;
    static bool showing_demo;
    time_t now = time(NULL);
    if (now != last) {
        forecast_t hours = {0};
        int offset = service_snapshot(&hours);
        bool unsynced = now < 1704067200;
        if (last == -1 || unsynced != showing_demo) {
            lv_obj_set_hidden(demo, !unsynced);
            showing_demo = unsynced;
        }
        // Demo starts at breakfast and uses uptime. Never invent a real forecast.
        time_t wall = unsynced ? 7*3600 + 30*60 + now
                               : now + offset*60;
        int seconds = (int)(wall % 86400);
        maru_home_weather(&hours, now, seconds);
        maru_home_time(seconds/3600, seconds/60%60);
        last = now;
    }
    maru_home_step(paused, false);
}

void app_main(void)
{
    uint32_t ready = 0;
    if (xTaskCreatePinnedToCore(display_task, "lcd_init", 8192, xTaskGetCurrentTaskHandle(),
                                5, NULL, 1) != pdPASS) abort();
    xTaskNotifyWait(0, UINT32_MAX, &ready, portMAX_DELAY);
    if (!ready || !bsp_display_lock(-1)) abort();
    lv_obj_t *screen = lv_screen_active();
    lv_obj_remove_style_all(screen);
    lv_obj_set_scrollable(screen, false);
    lv_obj_set_clickable(screen, true);
    maru_home_create(screen);
    demo = lv_label_create(screen);
    lv_label_set_text(demo, " DEMO ");
    lv_obj_set_style_bg_color(demo, lv_color_hex(0x312e43), 0);
    lv_obj_set_style_bg_opa(demo, LV_OPA_COVER, 0);
    lv_obj_set_style_text_color(demo, lv_color_hex(0xffe7ad), 0);
    lv_obj_set_pos(demo, 8, 8);
    lv_obj_set_clickable(demo, false);
    lv_obj_add_event_cb(screen, touch, LV_EVENT_PRESSED, NULL);
    lv_obj_add_event_cb(screen, touch, LV_EVENT_PRESSING, NULL);
    lv_obj_add_event_cb(screen, touch, LV_EVENT_RELEASED, NULL);
    lv_obj_add_event_cb(screen, touch, LV_EVENT_PRESS_LOST, NULL);
    tick(NULL);
    if (!lv_timer_create(tick, 20, NULL)) abort();
    bsp_display_unlock();
    ESP_ERROR_CHECK(bsp_display_brightness_set(65));
    esp_err_t err = service_start();
    if (err != ESP_OK) ESP_LOGW("doujia", "Offline: %s", esp_err_to_name(err));
    puts("DOUJIA READY 0.1.0-rc2");
}

