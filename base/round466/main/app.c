#include <stdio.h>
#include <string.h>
#include "driver/usb_serial_jtag.h"
#include "esp_heap_caps.h"
#include "esp_timer.h"
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#include "board.h"
#include "player.h"

extern const uint8_t day_data[] asm("_binary_day466_bin_start");
extern const uint8_t day_end[] asm("_binary_day466_bin_end");
extern const uint8_t food_data[] asm("_binary_lunch466_bin_start");
extern const uint8_t food_end[] asm("_binary_lunch466_bin_end");

static uint64_t now_ms(void) {return (uint64_t)esp_timer_get_time()/1000;}

static void poll_usb(player_t *player,uint64_t now) {
    static char line[32];
    static unsigned n;
    static bool invalid;
    char rx[64];
    int received=usb_serial_jtag_read_bytes(rx,sizeof rx,0);
    for(int i=0;i<received;i++) {
        if(rx[i]=='\r') continue;
        if(rx[i]!='\n') {
            if (n<sizeof line-1 && rx[i]>=32 && rx[i]<127) line[n++]=rx[i];
            else invalid=true;
            continue;
        }
        line[n]=0;
        if (n || invalid) {
            bool probe=!invalid && !strcmp(line,"DJ466?");
            bool ok=!invalid && !strncmp(line,"DJ466 ",6) && player_command(player,line+6,now);
            const char *reply=probe?"DJ466 STANDALONE 1\n":ok?"DJ466 OK\n":"DJ466 ERR\n";
            usb_serial_jtag_write_bytes(reply,strlen(reply),pdMS_TO_TICKS(15));
        }
        n=0;invalid=false;
    }
}

void app_main(void) {
    board_init();
    uint16_t *rgb=heap_caps_malloc(DJ_PIXELS*2,MALLOC_CAP_SPIRAM|MALLOC_CAP_8BIT);
    uint8_t *work=heap_caps_malloc(DAY_WORK,MALLOC_CAP_SPIRAM|MALLOC_CAP_8BIT);
    static day466_t decoder;
    ESP_ERROR_CHECK(rgb && work ? ESP_OK : ESP_ERR_NO_MEM);
    ESP_ERROR_CHECK(day466_open(&decoder,day_data,day_end-day_data,food_data,
        food_end-food_data,rgb,DJ_PIXELS,work,DAY_WORK)?ESP_OK:ESP_ERR_INVALID_CRC);
    usb_serial_jtag_driver_config_t cfg={.tx_buffer_size=512,.rx_buffer_size=512};
    bool usb=usb_serial_jtag_driver_install(&cfg)==ESP_OK;
    player_t player;
    int start=board_clock();
    player_init(&player,start,now_ms());
    uint64_t next_touch=0,next_frame=0;
    for (;;) {
        uint64_t now=now_ms();
        if (usb) poll_usb(&player,now);
        if (now>=next_touch) {
            int x=0,y=0;
            bool down=board_touch(&x,&y);
            player_touch(&player,down,x,y,now);
            next_touch=now+20;
        }
        if (now>=next_frame) {
            int change=player_render(&player,&decoder,now);
            ESP_ERROR_CHECK(change<0?ESP_ERR_INVALID_RESPONSE:ESP_OK);
            if (change) board_display(rgb,change==1);
            next_frame=now+10;
        }
        vTaskDelay(pdMS_TO_TICKS(3));
    }
}
