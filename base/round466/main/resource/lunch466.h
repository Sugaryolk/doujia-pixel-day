#pragma once
#include <stdint.h>
#include <stddef.h>
#include <stdbool.h>
enum { DJ_SIDE=466, DJ_PIXELS=466*466, DJ_FRAMES=160, DJ_MS=40 };
typedef struct {
    const uint8_t *src;
    uint16_t *pixels;
    unsigned frame;
} dj_lunch_t;

// Source must remain immutable. The output buffer needs 434312 bytes.
bool dj_lunch_open(dj_lunch_t *s,const uint8_t *src,size_t bytes,uint16_t *out,size_t pixels);
// Call only after successful open. Returns true when a redraw is needed.
bool dj_lunch_tick(dj_lunch_t *s,uint64_t elapsed_ms);

enum { DJ_CLOCK_X=197, DJ_CLOCK_Y=103, DJ_CLOCK_W=76, DJ_CLOCK_H=34 };
void dj_scene_clock(dj_lunch_t *s,int minute);
