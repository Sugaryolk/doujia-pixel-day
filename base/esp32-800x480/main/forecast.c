#include "forecast.h"
#include "cJSON.h"
#include <math.h>

int forecast_slot(const forecast_t *data, time_t when)
{
    if (when < data->start || when >= data->start + data->count * 3600) return -1;
    return (int)((when - data->start) / 3600);
}

static bool number(const cJSON *p, double min, double max, bool integer)
{
    return cJSON_IsNumber(p) && isfinite(p->valuedouble)
        && p->valuedouble >= min && p->valuedouble <= max
        && (!integer || p->valuedouble == trunc(p->valuedouble));
}

// Accept only complete, aligned hourly arrays. No partial update on failure.
bool forecast_parse(const char *text, time_t now, forecast_t *out)
{
    cJSON *root = cJSON_ParseWithOpts(text, NULL, true);
    const cJSON *hourly = cJSON_GetObjectItemCaseSensitive(root, "hourly");
    const cJSON *a = cJSON_GetObjectItemCaseSensitive(hourly, "time");
    const cJSON *b = cJSON_GetObjectItemCaseSensitive(hourly, "weather_code");
    const cJSON *c = cJSON_GetObjectItemCaseSensitive(hourly, "temperature_2m");
    const cJSON *d = cJSON_GetObjectItemCaseSensitive(hourly, "is_day");
    int n = cJSON_GetArraySize(a);
    bool valid = false;
    forecast_t next = { .stamp = now };
    if (!cJSON_IsArray(a) || !cJSON_IsArray(b) || !cJSON_IsArray(c) || !cJSON_IsArray(d)
        || n < 24 || n > FORECAST_HOURS || cJSON_GetArraySize(b) != n
        || cJSON_GetArraySize(c) != n || cJSON_GetArraySize(d) != n) goto done;
    a=a->child; b=b->child; c=c->child; d=d->child;
    next.count=n;
    for (int i=0; i<n; ++i, a=a->next, b=b->next, c=c->next, d=d->next) {
        if (!number(a,1704067200,4102444800,true) || !number(b,0,99,true)
            || !number(c,-99,99,false) || !number(d,0,1,true)) goto done;
        if (!i) next.start=(time_t)a->valuedouble;
        if (next.start%3600 || (time_t)a->valuedouble != next.start+i*3600) goto done;
        next.code[i]=b->valueint;
        next.temp[i]=(int8_t)lround(c->valuedouble);
        next.day[i]=d->valueint;
    }
    if (forecast_slot(&next,now) < 0) goto done;
    *out=next;
    valid=true;
done:
    cJSON_Delete(root);
    return valid;
}
