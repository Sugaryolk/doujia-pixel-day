#pragma once
#ifdef __cplusplus
extern "C" {
#endif
#include "lunch466.h"
enum { DAY_WORK=54715 };
typedef struct {
 const uint8_t *bin;
 uint8_t *work;
 uint16_t *rgb;
 dj_lunch_t lunch;
 int scene,frame,block,minute;
 unsigned start,lunch_size;
} day466_t;
/* Borrowed storage. Assets immutable, rgb and work disjoint. LVGL thread only. */
bool day466_open(day466_t *s,const uint8_t *bin,size_t bytes,const uint8_t *lunch,size_t n,uint16_t *rgb,size_t pixels,uint8_t *work,size_t cap);
int day466_scene(int local_minute);
int day466_frame(int scene,uint32_t elapsed);
/* -1 error (use original fallback), 0 unchanged, 1 full invalidation,
   2 actor, 4 clock, 6 both. Call after open, before showing the image. */
int day466_tick(day466_t *s,int local_minute,uint32_t now_ms);
int day466_show(day466_t *s,int scene,int frame,int local_minute);
void day466_close(day466_t *s);
#ifdef __cplusplus
}
#endif

