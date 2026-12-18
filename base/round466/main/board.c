// Adapted panel parameters and touch protocol. Changed brightness, display-on timing,
// transport and partial updates. See NOTICE.txt for upstream Apache-2.0 sources.
// Standalone transport for Waveshare ESP32-S3-Touch-AMOLED-1.75.
// Panel init parameters adapted from Waveshare BSP 3.0.1.
// Touch protocol per CST9217 driver 2.0.0. See NOTICE and licenses/.
#include "board.h"
#include "player.h"
#include "driver/gpio.h"
#include "driver/i2c_master.h"
#include "esp_lcd_io_spi.h"
#include "esp_lcd_panel_io.h"
#include "esp_heap_caps.h"
#include "freertos/FreeRTOS.h"
#include "freertos/semphr.h"
#include "freertos/task.h"
#include <string.h>

enum { LCD_RESET=39, TOUCH_RESET=40, AMP_ENABLE=46, ROWS=24, X_GAP=6 };
static esp_lcd_panel_io_handle_t io;
static i2c_master_dev_handle_t touch,rtc;
static uint16_t *last,*staging;
static SemaphoreHandle_t sent;
static bool visible;

static bool color_done(esp_lcd_panel_io_handle_t handle,esp_lcd_panel_io_event_data_t *evt,void *ctx) {
    BaseType_t wake=pdFALSE;
    xSemaphoreGiveFromISR((SemaphoreHandle_t)ctx,&wake);
    return wake==pdTRUE;
}
static void cmd(unsigned reg,const void *data,size_t len) {
    ESP_ERROR_CHECK(esp_lcd_panel_io_tx_param(io,0x02000000|(reg<<8),data,len));
}
static void window(unsigned reg,int begin,int end) {
    const uint8_t bytes[]={(uint8_t)(begin>>8),(uint8_t)begin,(uint8_t)(end>>8),(uint8_t)end};
    cmd(reg,bytes,sizeof bytes);
}
static void output(int pin) {
    ESP_ERROR_CHECK(gpio_set_level(pin,0));
    ESP_ERROR_CHECK(gpio_set_direction(pin,GPIO_MODE_OUTPUT));
}
static i2c_master_dev_handle_t peripheral(i2c_master_bus_handle_t bus,uint8_t addr) {
    if (i2c_master_probe(bus,addr,35)!=ESP_OK) return NULL;
    i2c_device_config_t cfg={.dev_addr_length=I2C_ADDR_BIT_LEN_7,.device_address=addr,.scl_speed_hz=100000};
    i2c_master_dev_handle_t h=NULL;
    return i2c_master_bus_add_device(bus,&cfg,&h)==ESP_OK?h:NULL;
}

void board_init(void) {
    output(AMP_ENABLE); // hold amplifier off, no codec or I2S
    output(LCD_RESET);
    output(TOUCH_RESET);
    sent=xSemaphoreCreateBinary();
    staging=heap_caps_malloc(DJ_SIDE*ROWS*sizeof(*staging),MALLOC_CAP_INTERNAL|MALLOC_CAP_DMA);
    last=heap_caps_malloc(DJ_PIXELS*sizeof(*last),MALLOC_CAP_SPIRAM|MALLOC_CAP_8BIT);
    ESP_ERROR_CHECK(sent && staging && last ? ESP_OK : ESP_ERR_NO_MEM);

    const spi_bus_config_t bus={
        .sclk_io_num=38,.data0_io_num=4,.data1_io_num=5,.data2_io_num=6,.data3_io_num=7,
        .max_transfer_sz=DJ_SIDE*ROWS*2
    };
    ESP_ERROR_CHECK(spi_bus_initialize(SPI2_HOST,&bus,SPI_DMA_CH_AUTO));
    const esp_lcd_panel_io_spi_config_t io_cfg={
        .cs_gpio_num=12,.dc_gpio_num=-1,.pclk_hz=40000000,.spi_mode=0,
        .lcd_cmd_bits=32,.lcd_param_bits=8,.trans_queue_depth=1,.flags.quad_mode=1,
        .on_color_trans_done=color_done,.user_ctx=sent
    };
    ESP_ERROR_CHECK(esp_lcd_new_panel_io_spi(SPI2_HOST,&io_cfg,&io));
    vTaskDelay(pdMS_TO_TICKS(15));
    ESP_ERROR_CHECK(gpio_set_level(LCD_RESET,1));
    ESP_ERROR_CHECK(gpio_set_level(TOUCH_RESET,1));
    vTaskDelay(pdMS_TO_TICKS(155));

    // 466 visible columns start at physical column 6. Set moderate brightness.
    static const uint8_t regs[][2]={
        {0x36,0},{0x3A,0x55},{0xFE,0x20},{0x19,0x10},{0x1C,0xA0},{0xFE,0},
        {0xC4,0x80},{0x3A,0x55},{0x35,0},{0x53,0x20},{0x51,0x80},{0x63,0xFF}
    };
    for (unsigned i=0;i<sizeof(regs)/sizeof(regs[0]);i++) cmd(regs[i][0],regs[i]+1,1);
    window(0x2a,X_GAP,X_GAP+DJ_SIDE-1);
    window(0x2b,0,DJ_SIDE-1);
    vTaskDelay(pdMS_TO_TICKS(600));
    cmd(0x11,NULL,0);
    vTaskDelay(pdMS_TO_TICKS(600));

    i2c_master_bus_config_t ic={.i2c_port=I2C_NUM_0,.sda_io_num=15,.scl_io_num=14,
        .clk_source=I2C_CLK_SRC_DEFAULT,.glitch_ignore_cnt=7,.flags.enable_internal_pullup=1};
    i2c_master_bus_handle_t handle=NULL;
    if (i2c_new_master_bus(&ic,&handle)==ESP_OK) {
        rtc=peripheral(handle,0x51);
        touch=peripheral(handle,0x5a);
    }
}

int board_clock(void) {
    uint8_t index=0,r[7];
    if (!rtc || i2c_master_transmit_receive(rtc,&index,1,r,sizeof r,45)!=ESP_OK) return -1;
    return rtc_seconds(r);
}

bool board_touch(int *x,int *y) {
    const uint8_t query[]={0xd0,0x00};
    uint8_t p[10];
    if (!touch || i2c_master_transmit(touch,query,2,12)!=ESP_OK) return false;
    vTaskDelay(pdMS_TO_TICKS(2));
    if (i2c_master_receive(touch,p,sizeof p,12)!=ESP_OK ||
        p[6]!=0xab || !(p[5]&127) || (p[0]&15)!=6) return false;
    *x=p[1]*16+(p[3]>>4); *y=p[2]*16+(p[3]&15);
    return *x<DJ_SIDE && *y<DJ_SIDE;
}

void board_display(const uint16_t *pixels,bool full) {
    int left=0,top=0,right=DJ_SIDE,bottom=DJ_SIDE;
    if (visible && !full && !changed_area(pixels,last,&left,&top,&right,&bottom)) return;
    const int width=right-left;
    for (int y=top;y<bottom;y+=ROWS) {
        int rows=bottom-y<ROWS?bottom-y:ROWS;
        for (int j=0;j<rows;j++) {
            int at=(y+j)*DJ_SIDE+left;
            for (int x=0;x<width;x++) staging[j*width+x]=__builtin_bswap16(pixels[at+x]);
            memcpy(last+at,pixels+at,width*2);
        }
        window(0x2a,left+X_GAP,right+X_GAP-1);
        window(0x2b,y,y+rows-1);
        ESP_ERROR_CHECK(esp_lcd_panel_io_tx_color(io,0x32002C00,staging,rows*width*2));
        // Decoder never writes into DMA storage. Do not refill a stripe still in use.
        ESP_ERROR_CHECK(xSemaphoreTake(sent,pdMS_TO_TICKS(250))==pdTRUE?ESP_OK:ESP_ERR_TIMEOUT);
    }
    if (!visible) {cmd(0x29,NULL,0);visible=true;}
}
