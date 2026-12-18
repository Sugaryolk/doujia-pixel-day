#pragma once
#include "lvgl.h"
#include "forecast.h"

void maru_home_create(lv_obj_t *parent);
void maru_home_detach(void);
void maru_home_weather(const forecast_t *hours,time_t now,int seconds_today);
void maru_home_time(int hour, int minute);
void maru_home_tap(void);
void maru_home_step(bool paused,bool reacting);


bool maru_home_grab(int x,int y);
void maru_home_drag(lv_point_t after);
bool maru_home_release(void);
