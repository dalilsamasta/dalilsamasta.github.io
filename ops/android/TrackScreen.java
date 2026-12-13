package com.dalil.samasta;   // ← بدّلها لاسم الباكدج بتاع مشروعك في Sketchware

/*
 * شاشة تتبع الطلب — native بالكامل (جافا + XML) مع كارت خريطة WebView صغير جواه.
 *
 * ===================== فين يتحط في Sketchware =====================
 * 1) الملف ده يتحط مع ملفات الجافا بتاعة المشروع (نفس مكان OrderTrackingApi.java
 *    اللي سلمناه قبل كده). لو مش عارف: Sketchware Pro → Tools → Add source file،
 *    أو حطه في مجلد java/com/dalil/samasta/ جوه المشروع.
 * 2) في شاشة التتبع الجديدة (TrackActivity) اعمل الـ Views بالأسماء (ids) اللي
 *    في أول bind() — أي واحد مش موجود بيتجاهله الكود من غير كراش.
 * 3) في حدث onCreate بتاع الشاشة حط السطرين دول:
 *
 *      String code  = getIntent().getStringExtra("order_code");
 *      String phone = getIntent().getStringExtra("order_phone");
 *      TrackScreen.start(this, code, phone);
 *
 * 4) في حدث onDestroy حط:
 *      TrackScreen.stop();
 *
 * ===================== التمرير من شاشة الطلبات =====================
 * في شاشة الطلبات، وقت الضغط على «تتبع»:
 *      Intent i = new Intent(getApplicationContext(), TrackActivity.class);
 *      i.putExtra("order_code",  orderCode);    // مثال: S-1212-4098
 *      i.putExtra("order_phone", customerPhone); // رقم العميل اللي عمل الأوردر
 *      startActivity(i);
 * (نفس الرقم اللي بيتحط في customer_phone وقت إنشاء الأوردر، لأن السيرفر
 *  بيرفض أي رقم تاني.)
 */

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.Typeface;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import android.text.TextUtils;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;

public class TrackScreen {

    // ===== إعدادات ثابتة =====
    private static final String SB  = "https://gqpaeycopasvkyqziivt.supabase.co";
    private static final String KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImdxcGFleWNvcGFzdmt5cXppaXZ0Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY0MDk5NTcsImV4cCI6MjExMTk4NTk1N30.-hIqUZ6blcFRGceDBzNoGzrxfbQD9qxESLZX8DGgO-k";
    private static final String MAP_BASE = "https://dalilsamasta.github.io/ops/map-driver.html";
    private static final int    POLL_MS  = 5000;

    private static final int NAVY   = Color.parseColor("#14224A");
    private static final int NAVY2  = Color.parseColor("#0E1A3C");
    private static final int NAVY3  = Color.parseColor("#1B3A6B");
    private static final int PAGE   = Color.parseColor("#F3F5FA");
    private static final int CREAM  = Color.parseColor("#FFF7EC");
    private static final int SOFT   = Color.parseColor("#F1F4FA");
    private static final int MUTED2 = Color.parseColor("#8C99B2");
    private static final int ORANGE = Color.parseColor("#F5822A");
    private static final int GREEN  = Color.parseColor("#12925A");
    private static final int MUTED  = Color.parseColor("#6C7A94");
    private static final int LINE   = Color.parseColor("#E5EAF3");

    private static Activity act;
    private static String code, phone;
    private static String authTok = "";
    private static String dev = "";
    private static Handler ui;
    private static Runnable poller;
    private static MapCard mapCard;
    private static JSONObject lastData;
    private static int selStars = 0;
    private static final boolean[] tags = new boolean[4];
    private static final String[] TAG_NAMES = {"محترم", "سريع", "لبق", "الوقت مناسب"};

    // ===================== دورة الحياة =====================

    public static void start(Activity a, String orderCode, String orderPhone) {
        act = a; code = orderCode; phone = orderPhone;
        dev = deviceId(a);
        if (phone == null || phone.trim().length() == 0) {
            android.content.SharedPreferences sp =
                    a.getSharedPreferences("dalil_last_order", Context.MODE_PRIVATE);
            phone = sp.getString("buyer_phone", sp.getString("phone", ""));
        }
        if (phone == null) phone = "";
        if (ui == null) ui = new Handler(Looper.getMainLooper());
        initMapCard(a);
        refresh();
        startPolling();
    }

    /** ناديها من onResume: نداء واحد فورًا ويرجع يحدّث كل ٥ ثواني. */
    public static void resume(Activity a) {
        act = a;
        if (ui == null) ui = new Handler(Looper.getMainLooper());
        refresh();
        startPolling();
    }

    public static void stop() {
        stopPolling();
        if (mapCard != null) { mapCard.destroy(); mapCard = null; }
        act = null;
    }

    private static void startPolling() {
        stopPolling();
        poller = new Runnable() {
            @Override public void run() {
                refresh();
                if (ui != null) ui.postDelayed(this, POLL_MS);
            }
        };
        ui.postDelayed(poller, POLL_MS);
    }

    private static void stopPolling() {
        if (ui != null && poller != null) ui.removeCallbacks(poller);
        poller = null;
    }

    // ===================== كارت الخريطة (WebView) =====================

    private static void initMapCard(Activity a) {
        FrameLayout host = find(a, "boxMap");
        if (host == null) return;                       // الكارت مش موجود في الشاشة
        ProgressBar pb = find(a, "mapProgress");
        mapCard = new MapCard(a, host, pb);
        mapCard.load(code, phone);
    }

    /**
     * كارت الخريطة: WebView صغير بياخد حجم الكارت بالظبط، بلا سكرول وبلا زوم،
     * وبيفتح صفحة الخريطة المبسطة اللي بترسم الماركرات وخط الشوارع (OSRM).
     */
    public static class MapCard {
        private final WebView wv;
        private final ProgressBar pb;

        public MapCard(Activity a, FrameLayout host, ProgressBar pb) {
            this.pb = pb;
            wv = new WebView(a);
            WebSettings s = wv.getSettings();
            s.setJavaScriptEnabled(true);
            s.setDomStorageEnabled(true);            // localStorage للصفحة
            s.setSupportZoom(false);
            s.setBuiltInZoomControls(false);
            s.setDisplayZoomControls(false);
            s.setLoadWithOverviewMode(true);
            s.setUseWideViewPort(true);
            s.setCacheMode(WebSettings.LOAD_DEFAULT);
            wv.setVerticalScrollBarEnabled(false);
            wv.setHorizontalScrollBarEnabled(false);
            wv.setOverScrollMode(View.OVER_SCROLL_NEVER);
            wv.setBackgroundColor(Color.parseColor("#E9EDF4"));
            wv.setLayerType(View.LAYER_TYPE_HARDWARE, null);
            wv.setWebChromeClient(new WebChromeClient());
            wv.setWebViewClient(new WebViewClient() {
                @Override public void onPageFinished(WebView v, String url) {
                    if (pb != null) pb.setVisibility(View.GONE);
                }
            });
            // يمنع الـ ScrollView الأب إنه يسرق اللمسة من الخريطة
            wv.setOnTouchListener(new View.OnTouchListener() {
                @Override public boolean onTouch(View v, MotionEvent e) {
                    if (e.getAction() == MotionEvent.ACTION_DOWN) v.getParent().requestDisallowInterceptTouchEvent(true);
                    else if (e.getAction() == MotionEvent.ACTION_UP || e.getAction() == MotionEvent.ACTION_CANCEL)
                        v.getParent().requestDisallowInterceptTouchEvent(false);
                    return false;
                }
            });
            host.addView(wv, new FrameLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
            if (pb != null) pb.setVisibility(View.VISIBLE);
        }

        public void load(String order, String phone) {
            if (wv == null) return;
            try {
                wv.loadUrl(MAP_BASE + "?order=" + URLEncoder.encode(order, "UTF-8")
                        + "&phone=" + URLEncoder.encode(phone, "UTF-8"));
            } catch (Exception ignored) { }
        }

        public void destroy() {
            if (wv == null) return;
            ViewGroup p = (ViewGroup) wv.getParent();
            if (p != null) p.removeView(wv);
            wv.loadUrl("about:blank");
            wv.removeAllViews();
            wv.destroy();
        }
    }

    // ===================== جلب البيانات =====================

    /** معرّف الجهاز من نفس مكان DalilPush (بدون اعتماد على كلاس تاني). */
    private static String deviceId(Activity a) {
        try {
            return a.getSharedPreferences("dl_rating", Context.MODE_PRIVATE)
                    .getString("dalil_device_id", "");
        } catch (Throwable t) {
            return "";
        }
    }

    /** توكن جلسة الحساب لو موجود (بريفلكشن عشان الملف يشتغل لوحده). */
    private static String sessionToken(Activity a) {
        try {
            Class<?> c = Class.forName(a.getPackageName() + ".DalilAccount");
            java.lang.reflect.Method m = c.getMethod("token", Context.class);
            Object v = m.invoke(null, a);
            return v == null ? "" : String.valueOf(v).trim();
        } catch (Throwable t) {
            return "";
        }
    }

    private static void refresh() {
        if (act == null) return;
        new Thread(new Runnable() {
            @Override public void run() {
                try {
                    authTok = sessionToken(act);
                    if (dev == null || dev.length() == 0) dev = deviceId(act);
                    JSONObject body = new JSONObject();
                    body.put("p_code", code == null ? "" : code);
                    if (phone != null && phone.trim().length() > 0) {
                        body.put("p_phone", phone.trim());
                    }
                    if (dev != null && dev.length() > 0) {
                        body.put("p_device", dev);
                    }
                    String res = post(SB + "/rest/v1/rpc/api_order_track_full", body.toString());
                    final JSONObject d = new JSONObject(res);
                    lastData = d;
                    if (ui != null) ui.post(new Runnable() {
                        @Override public void run() { if (act != null) bind(act, d); }
                    });
                } catch (final Exception e) {
                    final String m = (e.getMessage() == null || e.getMessage().length() == 0)
                            ? "تعذر تحميل بيانات الطلب" : e.getMessage();
                    if (ui != null) ui.post(new Runnable() {
                        @Override public void run() {
                            if (lastData == null) {
                                setText("tvStrip", m);
                                show("cardStrip", true);
                            } else {
                                setText("tvMapUpd", "التحديث فشل — بنحاول تاني");
                            }
                        }
                    });
                }
            }
        }).start();
    }

    private static String post(String urlStr, String json) throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL(urlStr).openConnection();
        c.setRequestMethod("POST");
        c.setConnectTimeout(15000);
        c.setReadTimeout(20000);
        c.setDoOutput(true);
        c.setRequestProperty("apikey", KEY);
        c.setRequestProperty("Authorization", "Bearer " + (authTok.length() > 0 ? authTok : KEY));
        c.setRequestProperty("Content-Type", "application/json");
        OutputStream os = c.getOutputStream();
        os.write(json.getBytes("UTF-8"));
        os.flush(); os.close();
        int rc = c.getResponseCode();
        InputStream in = (rc >= 200 && rc < 300) ? c.getInputStream() : c.getErrorStream();
        BufferedReader br = new BufferedReader(new InputStreamReader(in, "UTF-8"));
        StringBuilder sb = new StringBuilder();
        String l;
        while ((l = br.readLine()) != null) sb.append(l);
        br.close();
        String out = sb.toString();
        if (rc < 200 || rc >= 300) {
            String msg = "خطأ " + rc;
            try { JSONObject j = new JSONObject(out); msg = j.optString("message", j.optString("hint", msg)); } catch (Exception ignored) { }
            throw new Exception(msg);
        }
        return out;
    }

    // ===================== رسم الشاشة =====================

    /** نفس قيم التصميم المعتمد: كارت أبيض، نصف قطر 18dp، حشو 15dp، مسافة 12dp. */
    private static void styleCard(Activity a, String id) {
        View v = find(a, id);
        if (v == null) return;
        v.setBackground(DalilOrdersUi.round(DalilOrdersUi.WHITE, 18, a));
        v.setPadding(dp(a, 15), dp(a, 15), dp(a, 15), dp(a, 15));
        ViewGroup.LayoutParams lp = v.getLayoutParams();
        if (lp instanceof ViewGroup.MarginLayoutParams) {
            ((ViewGroup.MarginLayoutParams) lp).topMargin = dp(a, 12);
        }
        if (android.os.Build.VERSION.SDK_INT >= 21) v.setElevation(dp(a, 2));
    }

    private static void styleAll(Activity a) {
        String[] cards = {"cardCode", "cardStrip", "cardRate", "cardMap", "cardDriver",
                "cardSum", "cardTimeline", "cardBanner", "cancelBar"};
        for (String id : cards) styleCard(a, id);

        View hero = find(a, "cardHero");
        if (hero != null) {
            android.graphics.drawable.GradientDrawable g = new android.graphics.drawable.GradientDrawable(
                    android.graphics.drawable.GradientDrawable.Orientation.TL_BR,
                    new int[]{NAVY3, NAVY, Color.parseColor("#0C1633")});
            g.setCornerRadius(dp(a, 18));
            hero.setBackground(g);
            hero.setPadding(dp(a, 16), dp(a, 16), dp(a, 16), dp(a, 16));
            ViewGroup.LayoutParams lp = hero.getLayoutParams();
            if (lp instanceof ViewGroup.MarginLayoutParams) {
                ((ViewGroup.MarginLayoutParams) lp).topMargin = dp(a, 12);
            }
        }
        TextView t = find(a, "tvTitle");
        if (t != null) { t.setTextSize(20f); t.setTextColor(Color.WHITE); t.setTypeface(Typeface.DEFAULT_BOLD); }
        TextView n = find(a, "tvNote");
        if (n != null) { n.setTextSize(12.5f); n.setTextColor(0xBFFFFFFF); }
        TextView eta = find(a, "tvEta");
        if (eta != null) {
            eta.setTextSize(12f);
            eta.setTextColor(NAVY);
            eta.setTypeface(Typeface.DEFAULT_BOLD);
            eta.setBackground(DalilOrdersUi.round(Color.WHITE, 99, a));
            eta.setPadding(dp(a, 11), dp(a, 6), dp(a, 11), dp(a, 6));
        }
        TextView st = find(a, "tvState");
        if (st != null) { st.setTextSize(11f); st.setTextColor(0xFFB9C4D8); }
        TextView cod = find(a, "tvCode");
        if (cod != null) { cod.setTextSize(11.5f); cod.setTextColor(MUTED2); cod.setTypeface(Typeface.DEFAULT_BOLD); }
    }

    private static void bind(Activity a, JSONObject d) {
        styleAll(a);
        JSONObject o = d.optJSONObject("order");
        if (o == null) o = new JSONObject();
        JSONObject shop = d.optJSONObject("shop");
        if (shop == null) shop = new JSONObject();
        JSONObject drv = d.optJSONObject("driver");
        JSONArray items = d.optJSONArray("items");
        if (items == null) items = new JSONArray();

        String key = stateKey(d);
        String title, note, stateTxt, label, mapText;
        int step;
        if ("done".equals(key)) {
            step = 6; label = "اتسلّم"; title = "أوردرك وصل"; note = "اتأكد استلامك بكود التسليم"; stateTxt = "تم التسليم"; mapText = "";
        } else if ("rejected".equals(key)) {
            step = 0; label = "ملغي"; title = "الأوردر اتلغى"; note = "لو محتاج مساعدة كلم الدعم"; stateTxt = "ملغي"; mapText = "";
        } else if ("onway".equals(key)) {
            step = 5; label = "في الطريق"; title = "طلبك في الطريق ليك"; note = "السواق معاك على الخريطة"; stateTxt = "في الطريق"; mapText = "السواق في الطريق ليك";
        } else if ("picked".equals(key)) {
            step = 4; label = "استلم الأكل"; title = "السواق استلم طلبك"; note = "هيطلعلك في الطريق حالًا"; stateTxt = "اتسلم من المطعم"; mapText = "السواق استلم الأكل وفي الطريق ليك";
        } else if ("prepared".equals(key)) {
            step = 3; label = "السواق في الطريق للمطعم"; title = "السواق في الطريق للمطعم"; note = "بيستلم الأكل ويطلعلك"; stateTxt = "السواق رايح المطعم"; mapText = "السواق رايح المطعم";
        } else if ("accepted".equals(key)) {
            step = 2; label = "المطعم قبله"; title = "المطعم قبل طلبك"; note = "بيحضر الأكل دلوقتي"; stateTxt = "بيتحضر"; mapText = "";
        } else {
            step = 1; label = "مستني المطعم"; title = "طلبك وصل للمطعم"; note = "مستنيين المطعم يقبل الطلب"; stateTxt = "المطعم لسه ماقبلش"; mapText = "";
        }

        setText("tvCode", "طلب رقم " + o.optString("code", ""));
        setText("tvShop", shop.optString("name", ""));
        setText("tvTitle", title);
        setText("tvNote", note);
        setText("tvState", stateTxt);
        setText("tvEta", "done".equals(key) ? ("اتسلّم " + hm(o.optString("delivered_at", "")))
                : ("onway".equals(key) ? "في الطريق ليك" : "التحديث تلقائي"));
        setText("tvTlNow", label);

        buildProgress(a, step);
        buildTimeline(a, o, drv, step, label);

        // كود التسليم
        String dc = d.optString("code", "");
        boolean showCode = dc.length() > 0 && step >= 2 && step <= 5;
        show("cardCode", showCode);
        if (showCode) {
            setText("tvCodePill", step >= 4 ? "جاهز للتسليم" : "قبل الاستلام");
            buildDigits(a, dc);
        }

        // شريط الحالة
        boolean showStrip = (step == 0 || step == 1 || step == 6);
        show("cardStrip", showStrip);
        if (step == 0) setText("tvStrip", "الأوردر اتلغى");
        else if (step == 1) setText("tvStrip", "لسه المطعم ما قبلش الطلب");
        else if (step == 6) setText("tvStrip", "الأوردر وصل — تم التسليم");
        show("cardBanner", step == 1);
        show("btnCancel", step == 1);

        // الخريطة والسواق
        boolean hasMap = step >= 3 && step <= 5;
        show("cardMap", hasMap);
        if (hasMap) {
            setText("tvMapOverlay", mapText);
            setText("tvMapAway", mapText);
            setText("tvMapUpd", ago(drv == null ? -1 : drv.optInt("age_seconds", -1)));
        }
        boolean hasDrv = hasMap && drv != null;
        show("cardDriver", hasDrv);
        if (hasDrv) {
            String dvName = dash(drv.optString("name", ""));
            String dvPhone = dash(drv.optString("phone", ""));
            String dvOffice = dash(drv.optString("office_name", ""));
            String dvVeh = dash(drv.optString("vehicle_no", ""));
            setText("tvDrvAvatar", "—".equals(dvName) ? "؟" : dvName.substring(0, 1));
            setText("tvDrvName", dvName);
            StringBuilder line = new StringBuilder();
            line.append("—".equals(dvOffice) ? "مندوب توصيل" : ("مندوب " + dvOffice));
            if (!"—".equals(dvPhone)) line.append(" · ").append(dvPhone);
            if (!"—".equals(dvVeh)) line.append(" · عربية ").append(dvVeh);
            setText("tvDrvPlate", line.toString());
        }

        // ملخص الطلب
        setText("tvSumCount", items.length() + " أصناف · " + payText(o.optString("payment_method", "")));
        buildItems(a, items);
        setText("tvDelivery", money(o.optDouble("delivery_fee", 0)) );
        setText("tvTotal", money(o.optDouble("total", 0)));
        setText("tvAddress", o.optString("address", "").length() > 0 ? ("التوصيل على: " + o.optString("address", "")) : "");

        // التقييم
        JSONObject rating = d.optJSONObject("rating");
        boolean canRate = "done".equals(key) && rating == null;
        show("cardRate", canRate);
        if (rating != null) setText("tvRateNote", "قيّمت السواق " + rating.optInt("stars", 0) + " من 5 — شكرًا لك");
    }

    private static String stateKey(JSONObject d) {
        JSONObject o = d.optJSONObject("order");
        if (o == null) o = new JSONObject();
        String st = o.optString("status", "");
        if ("done".equals(st)) return "done";
        if ("rejected".equals(st) || "canceled".equals(st) || "cancelled".equals(st)) return "rejected";
        boolean picked = !o.isNull("picked_up_at") && o.optString("picked_up_at", "").length() > 0;
        boolean onway  = !o.isNull("on_way_at") && o.optString("on_way_at", "").length() > 0;
        if (picked) return onway ? "onway" : "picked";
        if (d.optJSONObject("driver") != null) return "prepared";
        if ("accepted".equals(st) || "in_progress".equals(st) || "on_way".equals(st)) return "accepted";
        return "waiting";
    }

    private static void buildProgress(Activity a, int step) {
        LinearLayout box = find(a, "boxPbar");
        if (box == null) return;
        box.removeAllViews();
        box.setLayoutDirection(View.LAYOUT_DIRECTION_RTL);
        for (int i = 0; i < 6; i++) {
            View v = new View(a);
            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(0, dp(a, 7), 1f);
            lp.setMargins(dp(a, 2), 0, dp(a, 2), 0);
            v.setLayoutParams(lp);
            v.setBackgroundColor(i < step ? ORANGE : Color.parseColor("#33FFFFFF"));
            box.addView(v);
        }
        LinearLayout lbl = find(a, "boxLabels");
        if (lbl != null && lbl.getChildCount() == 0) {
            lbl.setLayoutDirection(View.LAYOUT_DIRECTION_RTL);
            String[] names = {"اتأكد", "قبله", "اتحضر", "استلم", "في الطريق", "اتسلّم"};
            for (String n : names) {
                TextView t = new TextView(a);
                t.setText(n);
                t.setTextSize(9.5f);
                t.setTextColor(Color.parseColor("#B9C4D8"));
                t.setGravity(Gravity.CENTER);
                LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
                t.setLayoutParams(lp);
                lbl.addView(t);
            }
        }
    }

    private static void buildTimeline(Activity a, JSONObject o, JSONObject drv, int step, String label) {
        LinearLayout box = find(a, "boxTimeline");
        if (box == null) return;
        box.removeAllViews();
        String[][] rows = {
                {"اتأكد الطلب", "المطعم استلم الطلب", hm(o.optString("created_at", ""))},
                {"المطعم قبله", "الطلب دخل المطبخ", hm(o.optString("accepted_at", ""))},
                {"الأكل اتحضر", "الطلب جاهز للتسليم", hm(o.optString("in_progress_at", ""))},
                {"السواق استلم من المطعم", "الكابتن استلم الأكل", hm(o.optString("picked_up_at", ""))},
                {"السواق في الطريق ليك", drv != null ? ("مع " + drv.optString("name", "") + " وفي الطريق ليك") : "في الطريق ليك", hm(o.optString("on_way_at", ""))},
                {"اتسلّم", "وقت التسليم", hm(o.optString("delivered_at", ""))}
        };
        for (int i = 0; i < rows.length; i++) {
            boolean done = (i + 1) < step, now = (i + 1) == step;
            LinearLayout row = new LinearLayout(a);
            row.setOrientation(LinearLayout.HORIZONTAL);
            row.setGravity(Gravity.CENTER_VERTICAL);
            row.setPadding(0, dp(a, 8), 0, dp(a, 8));

            TextView dot = new TextView(a);
            dot.setText(done ? "✓" : String.valueOf(i + 1));
            dot.setTextSize(11f);
            dot.setTypeface(Typeface.DEFAULT_BOLD);
            dot.setGravity(Gravity.CENTER);
            dot.setTextColor(Color.WHITE);
            dot.setBackgroundColor(done ? GREEN : (now ? ORANGE : Color.parseColor("#C9D2E0")));
            row.addView(dot, new LinearLayout.LayoutParams(dp(a, 24), dp(a, 24)));

            LinearLayout mid = new LinearLayout(a);
            mid.setOrientation(LinearLayout.VERTICAL);
            LinearLayout.LayoutParams mlp = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
            mlp.setMargins(dp(a, 10), 0, dp(a, 10), 0);
            TextView t1 = new TextView(a);
            t1.setText(rows[i][0]);
            t1.setTextSize(13f);
            t1.setTypeface(Typeface.DEFAULT_BOLD);
            t1.setTextColor(done || now ? NAVY : MUTED);
            TextView t2 = new TextView(a);
            t2.setText(rows[i][1]);
            t2.setTextSize(11f);
            t2.setTextColor(MUTED);
            mid.addView(t1); mid.addView(t2);
            row.addView(mid, mlp);

            TextView tt = new TextView(a);
            tt.setText((i + 1) <= step && rows[i][2].length() > 0 ? rows[i][2] : "—");
            tt.setTextSize(11f);
            tt.setTextColor(MUTED);
            row.addView(tt);

            box.addView(row);
            if (i < rows.length - 1) {
                View line = new View(a);
                line.setBackgroundColor(LINE);
                LinearLayout.LayoutParams llp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(a, 1));
                llp.setMargins(dp(a, 32), 0, 0, 0);
                box.addView(line, llp);
            }
        }
    }

    private static void buildDigits(Activity a, String codeTxt) {
        LinearLayout box = find(a, "boxDigits");
        if (box == null || a == null) return;
        box.removeAllViews();
        box.setLayoutDirection(View.LAYOUT_DIRECTION_LTR);
        String digits = asciiDigits(codeTxt);
        for (int i = 0; i < digits.length(); i++) {
            TextView t = new TextView(a);
            t.setText(String.valueOf(digits.charAt(i)));
            t.setTextDirection(View.TEXT_DIRECTION_LTR);
            t.setLayoutDirection(View.LAYOUT_DIRECTION_LTR);
            t.setTextSize(20f);
            t.setTypeface(Typeface.DEFAULT_BOLD);
            t.setTextColor(NAVY);
            t.setGravity(Gravity.CENTER);
            t.setBackgroundColor(Color.parseColor("#F1F4FA"));
            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(dp(a, 40), dp(a, 48));
            lp.setMargins(dp(a, 3), 0, dp(a, 3), 0);
            box.addView(t, lp);
        }
    }

    private static void buildItems(Activity a, JSONArray items) {
        LinearLayout box = find(a, "boxItems");
        if (box == null) return;
        box.removeAllViews();
        for (int i = 0; i < items.length(); i++) {
            JSONObject it = items.optJSONObject(i);
            if (it == null) continue;
            LinearLayout row = new LinearLayout(a);
            row.setOrientation(LinearLayout.HORIZONTAL);
            row.setPadding(0, dp(a, 5), 0, dp(a, 5));
            TextView n = new TextView(a);
            n.setText(it.optInt("qty", 1) + "× " + it.optString("name", ""));
            n.setTextSize(12.5f);
            n.setTextColor(NAVY);
            n.setLayoutParams(new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
            TextView p = new TextView(a);
            p.setText(money(it.optInt("qty", 1) * it.optDouble("price", 0)));
            p.setTextSize(12.5f);
            p.setTextColor(MUTED);
            row.addView(n); row.addView(p);
            box.addView(row);
        }
    }

    // ===================== أزرار =====================

    /** ناديها من حدث الضغط على زر الاتصال في Sketchware. */
    public static void callDriver() {
        if (lastData == null) return;
        JSONObject drv = lastData.optJSONObject("driver");
        if (drv == null || act == null) return;
        String ph = drv.optString("phone", "");
        if (ph.length() == 0) return;
        act.startActivity(new Intent(Intent.ACTION_DIAL, Uri.parse("tel:" + ph)));
    }

    /** ناديها من حدث الضغط على زر واتساب. */
    public static void whatsappDriver() {
        if (lastData == null) return;
        JSONObject drv = lastData.optJSONObject("driver");
        if (drv == null || act == null) return;
        String ph = drv.optString("phone", "").replaceAll("\\D", "");
        if (ph.startsWith("0")) ph = "20" + ph.substring(1);
        try {
            act.startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse("https://wa.me/" + ph)));
        } catch (Exception e) { Toast.makeText(act, "واتساب مش متسطب", Toast.LENGTH_SHORT).show(); }
    }

    /** ناديها من حدث الضغط على «إلغاء الطلب». */
    public static void cancelOrder() {
        new Thread(new Runnable() {
            @Override public void run() {
                try {
                    JSONObject body = new JSONObject();
                    body.put("p_code", code); body.put("p_phone", phone);
                    post(SB + "/rest/v1/rpc/api_order_cancel", body.toString());
                    refresh();
                } catch (final Exception e) {
                    if (ui != null) ui.post(new Runnable() {
                        @Override public void run() { if (act != null) Toast.makeText(act, e.getMessage(), Toast.LENGTH_LONG).show(); }
                    });
                }
            }
        }).start();
    }

    /** نجمة اتضغطت في التقييم (1..5). */
    public static void setStars(int v) {
        selStars = v;
        setText("tvRateNote", v + " من 5 — شكرًا لتقييمك");
    }

    /** تاج اتضغط (0..3): محترم، سريع، لبق، الوقت مناسب. */
    public static void toggleTag(int i) {
        if (i >= 0 && i < tags.length) tags[i] = !tags[i];
    }

    /** ناديها من زر «إرسال تقييم السواق». */
    public static void sendRating(String comment) {
        if (selStars < 1) { setText("tvRateNote", "اختار عدد النجوم الأول"); return; }
        new Thread(new Runnable() {
            @Override public void run() {
                try {
                    JSONObject b = new JSONObject();
                    b.put("p_code", code);
                    b.put("p_phone", phone);
                    b.put("p_stars", selStars);
                    b.put("p_respectful", tags[0]);
                    b.put("p_fast", tags[1]);
                    b.put("p_polite", tags[2]);
                    b.put("p_on_time", tags[3]);
                    if (comment != null && comment.trim().length() > 0) b.put("p_comment", comment.trim());
                    post(SB + "/rest/v1/rpc/api_driver_rate", b.toString());
                    refresh();
                    if (ui != null) ui.post(new Runnable() {
                        @Override public void run() { setText("tvRateNote", "تم إرسال تقييمك — شكرًا لك"); show("cardRate", false); }
                    });
                } catch (Exception ignored) { }
            }
        }).start();
    }

    // ===================== أدوات صغيرة =====================

    private static String money(double v) {
        if (v == Math.rint(v)) return ((long) v) + " ج.م";
        return String.format("%.2f", v) + " ج.م";
    }

    private static String payText(String p) {
        p = p == null ? "" : p.toLowerCase();
        if (p.startsWith("cash")) return "كاش عند التسليم";
        if (p.startsWith("insta")) return "انستا باي";
        if (p.startsWith("wallet")) return "محفظة إلكترونية";
        return p;
    }

    private static String hm(String iso) {
        if (iso == null || iso.length() < 16) return "";
        try {
            String h = iso.substring(11, 13), m = iso.substring(14, 16);
            int hh = Integer.parseInt(h);
            String sfx = hh < 12 ? "ص" : "م";
            int h12 = hh % 12; if (h12 == 0) h12 = 12;
            return h12 + ":" + m + " " + sfx;
        } catch (Exception e) { return ""; }
    }

    private static String ago(int sec) {
        if (sec < 0) return "لسه مفيش تحديث";
        if (sec < 90) return "آخر تحديث دلوقتي";
        int m = Math.round(sec / 60f);
        if (m < 60) return "آخر تحديث قبل " + m + " د";
        return "آخر تحديث قبل " + Math.round(m / 60f) + " س";
    }

    private static String asciiDigits(String s) {
        if (s == null) return "";
        StringBuilder b = new StringBuilder();
        for (int i = 0; i < s.length(); i++) {
            char ch = s.charAt(i);
            if (ch >= '0' && ch <= '9') {
                b.append(ch);
            } else if (ch >= 0x0660 && ch <= 0x0669) {
                b.append((char) ('0' + (ch - 0x0660)));
            } else if (ch >= 0x06F0 && ch <= 0x06F9) {
                b.append((char) ('0' + (ch - 0x06F0)));
            }
        }
        if (b.length() == 0) return s.trim();
        return b.toString();
    }

    private static String dash(String s) {
        if (s == null) return "—";
        String v = s.trim();
        if (v.length() == 0 || "null".equalsIgnoreCase(v)) return "—";
        return v;
    }

    private static String firstChar(String s) { return (s == null || s.length() == 0) ? "؟" : s.substring(0, 1); }

    private static int dp(Context c, int v) { return Math.round(v * c.getResources().getDisplayMetrics().density); }

    @SuppressWarnings("unchecked")
    private static <T extends View> T find(Activity a, String id) {
        int res = a.getResources().getIdentifier(id, "id", a.getPackageName());
        if (res == 0) return null;
        try { return (T) a.findViewById(res); } catch (Exception e) { return null; }
    }

    private static void setText(String id, String v) {
        if (act == null) return;
        TextView t = find(act, id);
        if (t != null) t.setText(v == null ? "" : v);
    }

    private static void show(String id, boolean on) {
        if (act == null) return;
        View v = find(act, id);
        if (v != null) v.setVisibility(on ? View.VISIBLE : View.GONE);
    }
}
