#pragma once
#include <stdint.h>
#include <stdbool.h>
void board_init(void);
void board_display(const uint16_t *pixels, bool full);
int board_clock(void);
bool board_touch(int *x, int *y);
