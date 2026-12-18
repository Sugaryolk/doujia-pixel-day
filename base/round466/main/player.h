#pragma once
#include <stdint.h>
#include <stdbool.h>
#include "day466.h"

typedef struct {
    int start_second, preview, action;
    uint64_t synced, preview_at, action_at;
    int last_scene;
    int x0, y0, x, y;
    bool pressed;
    uint64_t down_at, seen_at;
    unsigned variant;
} player_t;
void player_init(player_t *p, int sec, uint64_t now);
int player_minute(const player_t *p, uint64_t now);
int player_scene(const player_t *p, uint64_t now);
void player_touch(player_t *p, bool down, int x, int y, uint64_t now);
bool player_command(player_t *p, const char *line, uint64_t now);
int player_render(player_t *p, day466_t *d, uint64_t now);
int rtc_seconds(const uint8_t *rtc);
bool changed_area(const uint16_t *a,const uint16_t *b,int *x0,int *y0,int *x1,int *y1);
