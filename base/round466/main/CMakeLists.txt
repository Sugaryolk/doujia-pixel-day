idf_component_register(
    SRCS "app.c" "board.c" "player.c" "resource/day466.c" "resource/lunch466.c"
    INCLUDE_DIRS "." "resource"
    PRIV_REQUIRES esp_timer esp_driver_gpio esp_driver_i2c esp_driver_spi
                  esp_driver_usb_serial_jtag esp_lcd esp_psram
    EMBED_FILES "resource/day466.bin" "resource/lunch466.bin"
)
