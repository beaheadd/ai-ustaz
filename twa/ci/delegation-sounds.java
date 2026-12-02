    // ── AI Ustaz: азан и такбир в уведомлениях о намазе (вставляет twa/ci/twa-ci.mjs звуки; владелец 01.12.2026:
    // «чтобы азан звучал, обычное уведомление и… между азаном и этим. Голос. Аллаху Акбар»; 02.12.2026: «полный азан,
    // часть азана и простое уведомление» — :adhan = «Полный азан», :takbir = «Часть азана», «Аллаху акбар» ×4).
    // Chrome отдаёт уведомления сайта aiustaz.pro этому приложению (делегирование TWA): platformTag — id уведомления
    // Chrome, в конце — тег из service worker'а (app/public/push-sw.js): «aiustaz-namaz:adhan» / «aiustaz-namaz:takbir».
    // По метке — свой канал со звуком из res/raw (азан или такбир, записи живого муэдзина: content/sounds/sources.json);
    // метка снимается, чтобы уведомление о намазе заменило напоминание с тем же тегом («одно живое уведомление»).
    // Без метки — как раньше (канал Chrome, обычный звук телефона). Звук — USAGE_NOTIFICATION: беззвучный режим
    // телефона его глушит (в мечети не зазвучит). Основа — пример NotificationDelegationService из
    // GoogleChrome/android-browser-helper (Apache-2.0; docs/источники-кода.md).
    private static final String МЕТКА_АЗАН = ":adhan";
    private static final String МЕТКА_ТАКБИР = ":takbir";

    private static String снятьМетку(String тег) {
        if (тег.endsWith(МЕТКА_АЗАН)) return тег.substring(0, тег.length() - МЕТКА_АЗАН.length());
        if (тег.endsWith(МЕТКА_ТАКБИР)) return тег.substring(0, тег.length() - МЕТКА_ТАКБИР.length());
        return тег;
    }

    @Override
    public boolean onNotifyNotificationWithChannel(String platformTag, int platformId,
            android.app.Notification notification, String channelName) {
        boolean азан = platformTag.endsWith(МЕТКА_АЗАН);
        if (!азан && !platformTag.endsWith(МЕТКА_ТАКБИР)) {
            return super.onNotifyNotificationWithChannel(platformTag, platformId, notification, channelName);
        }
        android.app.NotificationManager менеджер =
                (android.app.NotificationManager) getSystemService(android.content.Context.NOTIFICATION_SERVICE);
        if (android.os.Build.VERSION.SDK_INT >= 24 && !менеджер.areNotificationsEnabled()) return false;
        int ресурс = азан ? R.raw.aiustaz_adhan : R.raw.aiustaz_takbir;
        android.net.Uri звук = android.net.Uri.parse(android.content.ContentResolver.SCHEME_ANDROID_RESOURCE + "://"
                + getPackageName() + "/" + ресурс);
        String тег = снятьМетку(platformTag);
        if (android.os.Build.VERSION.SDK_INT >= 24) {
            android.app.Notification.Builder сборщик = android.app.Notification.Builder.recoverBuilder(this, notification);
            if (android.os.Build.VERSION.SDK_INT >= 26) {
                // Канал неизменяем после создания: новый звук — новый id (-v2…).
                String канал = азан ? "aiustaz-adhan-v1" : "aiustaz-takbir-v1";
                android.app.NotificationChannel к = менеджер.getNotificationChannel(канал);
                if (к == null) {
                    к = new android.app.NotificationChannel(канал, азан ? "Полный азан · Full adhan" : "Часть азана · Adhan (beginning)",
                            android.app.NotificationManager.IMPORTANCE_HIGH);
                    к.setSound(звук, new android.media.AudioAttributes.Builder()
                            .setContentType(android.media.AudioAttributes.CONTENT_TYPE_SONIFICATION)
                            .setUsage(android.media.AudioAttributes.USAGE_NOTIFICATION)
                            .build());
                    менеджер.createNotificationChannel(к);
                }
                if (к.getImportance() == android.app.NotificationManager.IMPORTANCE_NONE) {
                    // Канал азана выключен в настройках телефона — показать как обычно, без своего звука.
                    return super.onNotifyNotificationWithChannel(тег, platformId, notification, channelName);
                }
                сборщик.setChannelId(канал);
                // Как в DelegationService android-browser-helper: сводка группы не должна глушить звук самого уведомления.
                if (notification.getGroupAlertBehavior() == android.app.Notification.GROUP_ALERT_SUMMARY) {
                    сборщик.setGroupAlertBehavior(android.app.Notification.GROUP_ALERT_ALL);
                }
            }
            сборщик.setSound(звук);
            notification = сборщик.build();
        } else {
            notification.sound = звук;
        }
        менеджер.notify(тег, platformId, notification);
        return true;
    }

    @Override
    public void onCancelNotification(String platformTag, int platformId) {
        super.onCancelNotification(снятьМетку(platformTag), platformId);
    }
    // ── конец вставки AI Ustaz
