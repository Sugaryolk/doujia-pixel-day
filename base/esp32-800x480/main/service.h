#pragma once
#include "forecast.h"
#include "esp_err.h"
esp_err_t service_start(void);
int service_snapshot(forecast_t *copy);

