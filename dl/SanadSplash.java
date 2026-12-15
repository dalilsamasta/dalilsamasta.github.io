package com.dalilsamasta.app;

// =====================================================================================
//  SanadSplash.java  —  شاشة السبلاش أونلاين (دليل سمسطا / سند)  —  نسخة 3.6
// -------------------------------------------------------------------------------------
//  مكان الملف في Sketchware Pro:
//     المشروع → (الملفات / Java) → «Add Java file» / «إضافة ملف Java» → اسم الملف: SanadSplash
//     لو الباكدج بتاع المشروع مش com.dalilsamasta.app، غيّر السطر الأول بس.
//
//  السطر اللي في SplashActivity.onCreate:
//        SanadSplash.start(this, MainActivity.class);
//
//  الـ overloads:
//        SanadSplash.start(act, next)
//        SanadSplash.start(act, next, minMs)
//        SanadSplash.start(act, imageView1, next)
//        SanadSplash.start(act, imageView1, minMs, next)
//        SanadSplash.clearCache(act)     // مسح الكاش والعدّاد
//        SanadSplash.resetLaunch()       // للاختبار: تسمح للسبلاش يظهر تاني في نفس العملية
// -------------------------------------------------------------------------------------
//  قواعد النسخة دي:
//   1) سبلاش واحد بس لكل فتحة، والحماية مربوطة بنفس instance الشاشة: نفس الشاشة بتنادي
//      start() تاني (onCreate + onStart) = تتجاهل. شاشة جديدة (حتى في نفس العملية وبعد ثانية)
//      = سبلاش عادي. العداد last_key بيزيد مرة واحدة لكل شاشة.
//   2) الصورة اللي تتحط على الشاشة أول مرة هي اللي تفضل — مفيش استبدال في نفس الفتحة.
//   3) عشان كده التنزيل بقى "تحضير للفتحة الجاية": بعد ما نعرض سبلاش، بننزّل اللي بعده
//      في الكاش، والفتحة الجاية بتعرضه فورًا من غير ما تحل محل حاجة.
//   4) التبديل بالترتيب بـ sort_order والرجوع للأول، وأقرب مقاس لنسبة الشاشة، وأوفلاين شغال.
//   5) مفيش زر تخطي: أي لمسة في أي مكان بتتخطى. مفيش أي fade على الصورة نفسها — الانتقال
//      بيحصل بانتقال الشاشة (الشاشة الجديدة تظهر تدريجيًا فوق السبلاش)، فمفيش لحظة كحلي.
//   6) شريط الإشعارات وشريط التنقل شفافين، والصورة بتاخد الشاشة كلها.
//   7) الكود بيخفي أي عناصر زيادة في التصميم (نصوص وأزرار وأي ImageView تاني وأي view
//      اسمه فيه skip/logo/title) وبيخلّي خلفية الشاشة كحلي البراند — مرة واحدة كل فتحة،
//      فمحمد مش محتاج يمسح حاجة من التصميم.
//
//  التشخيص: DEBUG = true بيطلع AlertDialog بتقرير كامل (أهم حاجة الأول)، ونفس الكلام في
//  اللوج بتاج SanadSplash. بعد ما نخلص: خليها false.
// =====================================================================================

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Context;
import android.content.DialogInterface;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Color;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.util.DisplayMetrics;
import android.util.Log;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.ViewParent;
import android.view.Window;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.ImageView;
import android.widget.TextView;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.lang.ref.WeakReference;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;

public class SanadSplash {

    // ============ مفتاح التشخيص: خليها false بعد ما نخلص ============
    public static boolean DEBUG = false;

    // ---------- إعدادات Supabase ----------
    public static final String SUPABASE_URL = "https://gqpaeycopasvkyqziivt.supabase.co";
    public static final String SUPABASE_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImdxcGFleWNvcGFzdmt5cXppaXZ0Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY0MDk5NTcsImV4cCI6MjExMTk4NTk1N30.-hIqUZ6blcFRGceDBzNoGzrxfbQD9qxESLZX8DGgO-k";

    // لون البراند (كحلي سند)
    public static final String BRAND_COLOR = "#14224A";

    // جدول السبلاش
    public static final String TABLE = "splash_screens";

    private static final String TAG = "SanadSplash";
    private static final String PREFS = "sanad_splash";
    private static final String KEY_LAST = "last_key";        // آخر سبلاش ظهر (العدّاد)
    private static final String KEY_NEXT_KEY = "next_key";    // السبلاش اللي متحضّر في الكاش
    private static final String KEY_NEXT_URL = "next_url";    // رابط الصورة اللي في الكاش

    private static final int DEBUG_MIN_MS = 3000;             // في وضع التشخيص: أقل مدة ظهور

    // حالة التشغيل (سبلاش واحد في المرة)
    private static boolean done = false;
    private static boolean exiting = false;
    private static boolean imageShown = false;
    private static boolean fetched = false;
    private static Handler ui = null;
    private static Runnable nav = null;
    private static ImageView splashIv = null;
    private static Class<?> nextCls = null;

    // حماية "سبلاش واحد لكل فتحة" — مربوطة بنفس instance الشاشة
    private static int starts = 0;
    private static boolean launched = false;
    private static WeakReference<Activity> launchOwner = null;

    // اللي اترسم واللي اتختار
    private static String drawnKey = null;
    private static String pickedKey = null;
    private static String pickedUrl = null;

    // تشخيص
    private static final List<String> crit = new ArrayList<String>();   // أهم حاجة الأول
    private static final List<String> info = new ArrayList<String>();   // معلومات مساعدة
    private static int lastCode = 0;
    private static String lastErr = null;
    private static long lastBytes = 0L;
    private static boolean holdNav = false;

    // ================= نقطة البداية =================

    public static void start(Activity act, Class<?> next) {
        start(act, next, 1500);
    }

    public static void start(Activity act, Class<?> next, int minMs) {
        start(act, null, minMs, next);
    }

    public static void start(Activity act, ImageView iv, Class<?> next) {
        start(act, iv, 1500, next);
    }

    /** النسخة الكاملة. لو iv = null الكود بيلاقي أكبر ImageView في الشاشة لوحده. */
    public static void start(final Activity act, ImageView iv, final int minMs, final Class<?> next) {
        if (act == null) return;
        starts++;

        // الحماية بنفس instance الشاشة: نفس الشاشة = تجاهل، شاشة جديدة = سبلاش جديد
        Activity owner = (launchOwner != null) ? launchOwner.get() : null;
        if (launched && owner == act) {
            Log.i(TAG, "start ignored (same activity instance) #" + starts);
            return;
        }

        launched = true;
        launchOwner = new WeakReference<Activity>(act);
        nextCls = next;

        if (iv != null) {
            begin(act, iv, minMs);
            return;
        }
        try {
            final ViewGroup content = (ViewGroup) act.findViewById(android.R.id.content);
            content.post(new Runnable() {
                public void run() {
                    begin(act, biggestIv(content), minMs);
                }
            });
        } catch (Throwable t) {
            crit("startEx=" + name(t) + ":" + trim(t.getMessage(), 90));
            showReport(act, true);
        }
    }

    /** للاختبار: تسمح للسبلاش يظهر تاني في نفس العملية. */
    public static void resetLaunch() {
        launched = false;
        launchOwner = null;
    }

    /**
     * اختياري: ناديها من onDestroy بتاع شاشة السبلاش لو حبيت تصفّر الفلاج بنفسك.
     * مش مطلوبة: الحماية بتقارن الـ instance، فشاشة جديدة بتشتغل عادي من غيرها.
     */
    public static void release(Activity act) {
        Activity owner = (launchOwner != null) ? launchOwner.get() : null;
        if (act == null || owner == act) {
            launched = false;
            launchOwner = null;
        }
    }

    // ================= الشغل الأساسي =================
    // اسمها begin مش run عشان متتعارضش مع Runnable.run() جوه الكلاسات المجهولة
    private static void begin(final Activity act, ImageView iv, int minMs) {
        try {
            splashIv = iv;
            done = false;
            exiting = false;
            imageShown = false;
            fetched = false;
            drawnKey = null;
            pickedKey = null;
            pickedUrl = null;
            crit.clear();
            info.clear();
            holdNav = false;

            info("starts=" + starts);
            info("perm=" + (hasInternet(act) ? "OK" : "NO"));
            info("iv=" + (iv != null ? "found" : "NULL"));

            edgeToEdge(act);
            if (iv != null) iv.setBackgroundColor(Color.parseColor(BRAND_COLOR));

            // نشيل عناصر التصميم القديمة (لوجو/اسم/زر تخطي) قبل ما أي صورة تترسم
            try {
                ViewGroup content = (ViewGroup) act.findViewById(android.R.id.content);
                stripExtras(content, iv);
            } catch (Throwable t) {
                info("stripOuterEx=" + name(t));
            }

            final SharedPreferences sp = act.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
            final File cache = new File(act.getFilesDir(), "sanad_splash.img");

            // 1) السبلاش اللي اتحضّر في الفتحة اللي فاتت يظهر فورًا (مفيش استبدال بعد كده)
            final String nextKey = sp.getString(KEY_NEXT_KEY, null);
            final boolean havePrefetch = cache.exists() && nextKey != null && nextKey.length() > 0;
            info("cache=" + (cache.exists() ? "Y" : "N") + " prefetch=" + (havePrefetch ? nextKey : "NONE"));

            if (havePrefetch) {
                Bitmap bmp = decode(cache);
                if (bmp != null) {
                    apply(act, bmp);
                    drawnKey = nextKey;
                    info("shown=" + nextKey);
                } else {
                    fallback(act);
                }
            } else {
                fallback(act);
            }

            // 2) أي لمسة في أي مكان = تخطي (بـ fade)
            hookTap(act);

            // 3) في الخلفية: نجهّز السبلاش اللي بعده (أو ننزّل ونعرض لو مفيش تحضير)
            final boolean hadPrefetch = (drawnKey != null);
            new Thread(new Runnable() {
                public void run() {
                    try {
                        fetch(act, sp, cache, hadPrefetch, nextKey);
                    } catch (Throwable t) {
                        crit("fetchEx=" + name(t) + ":" + trim(t.getMessage(), 90));
                        showReport(act, true);
                    }
                }
            }).start();

            // 4) الانتقال التلقائي بعد أقل مدة (في وضع التشخيص 3 ثواني على الأقل)
            long navDelay = Math.max(400, minMs);
            if (DEBUG && navDelay < DEBUG_MIN_MS) navDelay = DEBUG_MIN_MS;
            scheduleNav(act, navDelay);
        } catch (Throwable t) {
            crit("beginEx=" + name(t) + ":" + trim(t.getMessage(), 90));
            showReport(act, true);
            scheduleNav(act, DEBUG ? DEBUG_MIN_MS : Math.max(400, minMs));
        }
    }

    // ================= أي لمسة = تخطي =================
    private static void hookTap(final Activity act) {
        View.OnTouchListener tl = new View.OnTouchListener() {
            public boolean onTouch(View v, MotionEvent e) {
                if (e.getActionMasked() == MotionEvent.ACTION_DOWN) {
                    exitToNext(act);
                }
                return true;
            }
        };
        try {
            View root = act.findViewById(android.R.id.content);
            if (root != null) root.setOnTouchListener(tl);
        } catch (Throwable t) {
            info("tapRootEx=" + name(t));
        }
        try {
            if (splashIv != null) splashIv.setOnTouchListener(tl);
        } catch (Throwable t) {
            info("tapIvEx=" + name(t));
        }
    }

    // ================= التنزيل والعرض =================
    private static void fetch(final Activity act, SharedPreferences sp, File cache,
                              boolean hadPrefetch, String shownKey) {
        if (fetched) return;      // مرة واحدة لكل فتحة
        fetched = true;
        boolean failed = true;

        try {
            if (hadPrefetch) {
                // اللي اترسم جاي من الكاش: نثبّت العدّاد عليه، وبعدين نجهّز اللي بعده
                sp.edit().putString(KEY_LAST, shownKey).apply();
                failed = false;
                prefetch(act, sp, cache, shownKey);
            } else {
                // مفيش تحضير: ننزّل اللي بعد آخر واحد ظهر ونعرضه (صورة واحدة بس)
                String u = pickNext(act, sp, sp.getString(KEY_LAST, null));
                if (u == null || u.length() == 0) {
                    crit("imgUrl=NULL — مفيش رابط صورة اتختار");
                } else {
                    File tmp = new File(act.getFilesDir(), "sanad_splash.tmp");
                    boolean ok = download(u, tmp);
                    if (!ok) {
                        crit("dl=FAIL code=" + lastCode + " bytes=" + lastBytes + " err=" + trim(lastErr, 100));
                        crit("url=" + u);
                    } else if (!(tmp.renameTo(cache) || copyOver(tmp, cache))) {
                        crit("dl=OK bytes=" + lastBytes + " بس الملف ماتحفظش (rename/copy فشل)");
                    } else {
                        final Bitmap bmp = decode(cache);
                        if (bmp == null) {
                            crit("decode=NULL — الملف نزل (" + lastBytes + " بايت) بس مش صورة صالحة");
                        } else {
                            final String key = pickedKey;
                            sp.edit().putString(KEY_LAST, key).apply();
                            act.runOnUiThread(new Runnable() {
                                public void run() {
                                    if (exiting || done) return;
                                    if (drawnKey != null && !drawnKey.equals(key)) return;   // ممنوع استبدال سبلاش بسبلاش
                                    apply(act, bmp);
                                    drawnKey = key;
                                }
                            });
                            info("shown=" + key + " bytes=" + lastBytes);
                            failed = false;
                            // نجهّز اللي بعده في الكاش للفتحة الجاية (مش بيغيّر اللي على الشاشة)
                            prefetch(act, sp, cache, key);
                        }
                    }
                }
            }
        } catch (Throwable t) {
            crit("fetchBodyEx=" + name(t) + ":" + trim(t.getMessage(), 90));
        }

        showReport(act, failed);
    }

    /** بينزّل السبلاش اللي بعد afterKey ويحطه في الكاش من غير ما يلمس الشاشة. */
    private static void prefetch(Activity act, SharedPreferences sp, File cache, String afterKey) {
        try {
            String u = pickNext(act, sp, afterKey);
            if (u == null || u.length() == 0) {
                info("prefetch=NONE");
                return;
            }
            File tmp = new File(act.getFilesDir(), "sanad_splash.tmp");
            if (!download(u, tmp)) {
                info("prefetchDL=FAIL code=" + lastCode);
                return;
            }
            if (!(tmp.renameTo(cache) || copyOver(tmp, cache))) {
                info("prefetchSave=FAIL");
                return;
            }
            sp.edit().putString(KEY_NEXT_KEY, pickedKey).putString(KEY_NEXT_URL, u).apply();
            info("prefetch=" + pickedKey + " bytes=" + lastBytes);
        } catch (Throwable t) {
            info("prefetchEx=" + name(t));
        }
    }

    // بترجع رابط الصورة الأنسب بعد afterKey، أو null لو مفيش نت / مفيش سبلاش مفعّل.
    private static String pickNext(Activity act, SharedPreferences sp, String afterKey) throws Exception {
        DisplayMetrics dm = act.getResources().getDisplayMetrics();
        float screenAspect = (float) dm.widthPixels / (float) dm.heightPixels;
        String base = SUPABASE_URL + "/rest/v1/" + TABLE;

        // استعلام 1: كل الأعمدة. لو فشل بنجرّب الأعمدة الصريحة.
        String body = httpGet(base + "?select=*&is_active=eq.true");
        info("http1=" + lastCode);
        if (body == null) {
            info("http1err=" + trim(lastErr, 60));
            body = httpGet(base + "?select=splash_key,image_url,aspect,sort_order,width,height&is_active=eq.true");
            info("http2=" + lastCode);
            if (body == null) {
                info("http2err=" + trim(lastErr, 60));
                return null;
            }
        }

        JSONArray arr = new JSONArray(body);
        info("rows=" + arr.length());
        if (arr.length() == 0) return null;

        // نجمّع النسخ بحسب splash_key
        LinkedHashMap<String, List<JSONObject>> byKey = new LinkedHashMap<String, List<JSONObject>>();
        boolean anySort = false;
        for (int i = 0; i < arr.length(); i++) {
            JSONObject o = arr.getJSONObject(i);
            String k = o.optString("splash_key", "");
            if (k == null || k.length() == 0) k = "splash";
            if (o.has("sort_order")) anySort = true;
            List<JSONObject> list = byKey.get(k);
            if (list == null) {
                list = new ArrayList<JSONObject>();
                byKey.put(k, list);
            }
            list.add(o);
        }
        if (byKey.isEmpty()) return null;
        info("keys=" + byKey.size() + (anySort ? " sortY" : " sortN"));

        // ترتيب المجموعات: sort_order، ولو مش موجود خالص → أبجدي بالـ splash_key
        final LinkedHashMap<String, Integer> order = new LinkedHashMap<String, Integer>();
        List<String> keys = new ArrayList<String>(byKey.keySet());
        for (int i = 0; i < keys.size(); i++) {
            List<JSONObject> rows = byKey.get(keys.get(i));
            int min = Integer.MAX_VALUE;
            for (int j = 0; j < rows.size(); j++) {
                JSONObject r = rows.get(j);
                if (r.has("sort_order")) {
                    int so = r.optInt("sort_order", Integer.MAX_VALUE);
                    if (so < min) min = so;
                }
            }
            order.put(keys.get(i), Integer.valueOf(min));
        }
        if (anySort) {
            Collections.sort(keys, new Comparator<String>() {
                public int compare(String a, String b) {
                    int va = order.get(a).intValue();
                    int vb = order.get(b).intValue();
                    if (va != vb) return va < vb ? -1 : 1;
                    return a.compareToIgnoreCase(b);
                }
            });
        } else {
            Collections.sort(keys, new Comparator<String>() {
                public int compare(String a, String b) {
                    return a.compareToIgnoreCase(b);
                }
            });
        }

        // التبديل: اللي بعد afterKey، ولما نوصل لآخر واحد نرجع للأول
        int idx = 0;
        if (afterKey != null && afterKey.length() > 0) {
            int found = keys.indexOf(afterKey);
            if (found >= 0) idx = (found + 1) % keys.size();
        }
        String key = keys.get(idx);

        // أقرب نسخة لنسبة الشاشة جوه السبلاش المختار
        List<JSONObject> variants = byKey.get(key);
        JSONObject best = null;
        double bestDiff = Double.MAX_VALUE;
        for (int i = 0; i < variants.size(); i++) {
            JSONObject v = variants.get(i);
            double a = v.optDouble("aspect", 0);
            if (a <= 0) {
                double w = v.optDouble("width", 0);
                double h = v.optDouble("height", 0);
                a = (w > 0 && h > 0) ? (w / h) : 0.5625;
            }
            double diff = Math.abs(a - screenAspect);
            if (diff < bestDiff) {
                bestDiff = diff;
                best = v;
            }
        }
        if (best == null) return null;

        String u = best.optString("image_url", "");
        if (u == null) u = "";
        pickedKey = key;
        pickedUrl = u;
        info("picked=" + key + " img=" + shortUrl(u));
        return u;
    }

    // ================= شفافية الأشرطة =================
    private static void edgeToEdge(Activity act) {
        try {
            Window w = act.getWindow();
            w.addFlags(WindowManager.LayoutParams.FLAG_DRAWS_SYSTEM_BAR_BACKGROUNDS);
            w.setStatusBarColor(Color.TRANSPARENT);
            w.setNavigationBarColor(Color.TRANSPARENT);

            if (Build.VERSION.SDK_INT >= 29) {
                w.setStatusBarContrastEnforced(false);
                w.setNavigationBarContrastEnforced(false);
            }

            if (Build.VERSION.SDK_INT >= 30) {
                w.setDecorFitsSystemWindows(false);
                WindowInsetsController c = w.getInsetsController();
                if (c != null) {
                    c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
                }
            } else {
                View decor = w.getDecorView();
                int flags = View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                        | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                        | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION;
                decor.setSystemUiVisibility(flags);
            }
        } catch (Throwable t) {
            info("barsEx=" + name(t));
        }
    }

    // ================= الانتقال =================
    private static void scheduleNav(final Activity act, long delayMs) {
        if (ui == null) ui = new Handler(Looper.getMainLooper());
        if (nav != null) ui.removeCallbacks(nav);
        nav = new Runnable() {
            public void run() {
                exitToNext(act);
            }
        };
        ui.postDelayed(nav, Math.max(0, delayMs));
    }

    /** fade out ناعم وبعدها الانتقال — بيستخدمه التخطي والانتهاء التلقائي. */
    /**
     * الخروج للشاشة اللي بعدها: مفيش أي alpha على الصورة. الشاشة الجديدة هي اللي بتظهر
     * تدريجيًا فوق السبلاش (fade_in) والسبلاش بيتقفل (fade_out) — فمفيش لحظة كحلي.
     */
    private static void exitToNext(final Activity act) {
        if (done || exiting) return;
        exiting = true;
        done = true;
        if (ui != null && nav != null) {
            ui.removeCallbacks(nav);
            nav = null;
        }
        try {
            if (act == null || act.isFinishing()) return;
            if (nextCls != null) {
                Intent i = new Intent(act, nextCls);
                act.startActivity(i);
            }
            // أندرويد 14+ (API 34): المسار الجديد للانتقالات — بالانعكاس عشان ميأثرش على الكومبايل
            try {
                if (Build.VERSION.SDK_INT >= 34) {
                    java.lang.reflect.Method m = Activity.class.getMethod(
                            "overrideActivityTransition", int.class, int.class, int.class);
                    m.invoke(act, Integer.valueOf(0),
                            Integer.valueOf(android.R.anim.fade_in),
                            Integer.valueOf(android.R.anim.fade_out));
                }
            } catch (Throwable ignored) { }
            act.overridePendingTransition(android.R.anim.fade_in, android.R.anim.fade_out);
            act.finish();
        } catch (Throwable t) {
            info("navEx=" + name(t));
        }
    }

    // ================= نت + كاش =================
    private static String httpGet(String u) {
        HttpURLConnection c = null;
        lastCode = 0;
        lastErr = null;
        try {
            c = (HttpURLConnection) new URL(u).openConnection();
            c.setConnectTimeout(6000);
            c.setReadTimeout(8000);
            c.setRequestProperty("apikey", SUPABASE_KEY);
            c.setRequestProperty("Authorization", "Bearer " + SUPABASE_KEY);
            c.setRequestProperty("Accept", "application/json");
            lastCode = c.getResponseCode();
            if (lastCode < 200 || lastCode >= 300) {
                lastErr = readAll(c.getErrorStream());
                return null;
            }
            return readAll(c.getInputStream());
        } catch (Throwable t) {
            lastErr = name(t) + ":" + trim(t.getMessage(), 60);
            return null;
        } finally {
            if (c != null) c.disconnect();
        }
    }

    private static boolean download(String u, File dest) {
        HttpURLConnection c = null;
        FileOutputStream fos = null;
        lastCode = 0;
        lastErr = null;
        lastBytes = 0L;
        try {
            c = (HttpURLConnection) new URL(u).openConnection();
            c.setConnectTimeout(7000);
            c.setReadTimeout(10000);
            lastCode = c.getResponseCode();
            if (lastCode < 200 || lastCode >= 300) {
                lastErr = readAll(c.getErrorStream());
                return false;
            }
            InputStream in = c.getInputStream();
            fos = new FileOutputStream(dest);
            byte[] buf = new byte[8192];
            int n;
            while ((n = in.read(buf)) > 0) {
                fos.write(buf, 0, n);
                lastBytes += n;
            }
            fos.flush();
            in.close();
            return true;
        } catch (Throwable t) {
            lastErr = name(t) + ":" + trim(t.getMessage(), 60);
            return false;
        } finally {
            try { if (fos != null) fos.close(); } catch (Throwable ignored) { }
            if (c != null) c.disconnect();
        }
    }

    private static String readAll(InputStream in) {
        if (in == null) return null;
        try {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[8192];
            int n;
            while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
            in.close();
            return out.toString("UTF-8");
        } catch (Throwable t) {
            return null;
        }
    }

    private static boolean copyOver(File from, File to) {
        try {
            InputStream in = new FileInputStream(from);
            FileOutputStream out = new FileOutputStream(to);
            byte[] buf = new byte[8192];
            int n;
            while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
            in.close();
            out.close();
            from.delete();
            return true;
        } catch (Throwable t) {
            return false;
        }
    }

    private static Bitmap decode(File f) {
        try {
            BitmapFactory.Options o = new BitmapFactory.Options();
            o.inPreferredConfig = Bitmap.Config.ARGB_8888;
            return BitmapFactory.decodeFile(f.getAbsolutePath(), o);
        } catch (Throwable t) {
            return null;
        }
    }

    // ================= تنضيف عناصر التصميم القديمة =================
    /** بيخفي كل النصوص والأزرار والصور التانية، ويسيب الـ ImageView بتاع السبلاش بس. */
    private static void stripExtras(ViewGroup content, ImageView keepIv) {
        if (content == null) return;
        try {
            content.setBackgroundColor(Color.parseColor(BRAND_COLOR));
        } catch (Throwable ignored) { }
        try {
            int hidden = stripWalk(content, keepIv);
            info("stripped=" + hidden);
        } catch (Throwable t) {
            info("stripEx=" + name(t));
        }
    }

    private static int stripWalk(ViewGroup parent, ImageView keepIv) {
        int hidden = 0;
        try {
            int count = parent.getChildCount();
            for (int i = 0; i < count; i++) {
                View v = parent.getChildAt(i);
                if (v == null || v == keepIv) continue;
                boolean ancestor = isAncestorOf(v, keepIv);
                if (!ancestor) {
                    if (v instanceof TextView || v instanceof Button
                            || (v instanceof ImageView && keepIv != null)) {
                        if (v.getVisibility() != View.GONE) {
                            v.setVisibility(View.GONE);
                            hidden++;
                        }
                        continue;
                    }
                    if (v.getId() != View.NO_ID && idLooksLikeExtra(v)) {
                        if (v.getVisibility() != View.GONE) {
                            v.setVisibility(View.GONE);
                            hidden++;
                        }
                        continue;
                    }
                }
                if (v instanceof ViewGroup) {
                    hidden += stripWalk((ViewGroup) v, keepIv);
                }
            }
        } catch (Throwable ignored) { }
        return hidden;
    }

    private static boolean idLooksLikeExtra(View v) {
        try {
            String n = v.getResources().getResourceEntryName(v.getId());
            if (n == null) return false;
            n = n.toLowerCase();
            return n.contains("skip") || n.contains("logo") || n.contains("title");
        } catch (Throwable t) {
            return false;
        }
    }

    /** هل v جوه شجرة الـ target؟ (عشان منخبّيش الحاوية اللي فيها صورة السبلاش). */
    private static boolean isAncestorOf(View v, View target) {
        if (v == null || target == null) return false;
        try {
            ViewParent p = target.getParent();
            while (p != null) {
                if (p == v) return true;
                if (!(p instanceof View)) return false;
                p = ((View) p).getParent();
            }
        } catch (Throwable ignored) { }
        return false;
    }

    // ================= عرض الصورة =================
    private static void apply(Activity act, Bitmap bmp) {
        if (splashIv == null || bmp == null) return;
        try {
            splashIv.setBackgroundColor(Color.parseColor(BRAND_COLOR));
            splashIv.setImageBitmap(bmp);
            splashIv.setAlpha(1f);
            imageShown = true;

            DisplayMetrics dm = act.getResources().getDisplayMetrics();
            float screenAspect = (float) dm.widthPixels / (float) dm.heightPixels;
            float imgAspect = (float) bmp.getWidth() / (float) bmp.getHeight();

            // نفس نسبة الشاشة تقريبًا → CENTER_CROP. صورة أطول بكتير → FIT_CENTER.
            if (imgAspect < screenAspect * 0.85f) {
                splashIv.setScaleType(ImageView.ScaleType.FIT_CENTER);
            } else {
                splashIv.setScaleType(ImageView.ScaleType.CENTER_CROP);
            }
        } catch (Throwable t) {
            info("applyEx=" + name(t));
        }
    }

    private static void fallback(Activity act) {
        if (splashIv == null) return;
        try {
            int id = act.getResources().getIdentifier("sanad_splash", "drawable", act.getPackageName());
            if (id == 0) id = act.getResources().getIdentifier("splash", "drawable", act.getPackageName());
            info("drawable=" + id);
            if (id != 0) {
                splashIv.setScaleType(ImageView.ScaleType.CENTER_CROP);
                splashIv.setImageResource(id);
                imageShown = true;
            } else {
                splashIv.setBackgroundColor(Color.parseColor(BRAND_COLOR));
                splashIv.setImageDrawable(null);
            }
        } catch (Throwable t) {
            info("fallbackEx=" + name(t));
        }
    }

    /** أكبر ImageView في الشاشة — عشان الكود ميلزمكش باسم الـ view. */
    private static ImageView biggestIv(ViewGroup g) {
        ImageView best = null;
        long bestArea = -1;
        try {
            int count = g.getChildCount();
            for (int i = 0; i < count; i++) {
                View v = g.getChildAt(i);
                if (v instanceof ImageView) {
                    long area = (long) v.getWidth() * (long) v.getHeight();
                    if (area > bestArea) {
                        bestArea = area;
                        best = (ImageView) v;
                    }
                } else if (v instanceof ViewGroup) {
                    ImageView inner = biggestIv((ViewGroup) v);
                    if (inner != null) {
                        long area = (long) inner.getWidth() * (long) inner.getHeight();
                        if (area > bestArea) {
                            bestArea = area;
                            best = inner;
                        }
                    }
                }
            }
        } catch (Throwable t) {
            info("findIvEx=" + name(t));
        }
        return best;
    }

    /** مسح الكاش والعدّاد (لو حبيت تجبر التطبيق يبدأ من الأول). */
    public static void clearCache(Context ctx) {
        try {
            new File(ctx.getFilesDir(), "sanad_splash.img").delete();
            new File(ctx.getFilesDir(), "sanad_splash.tmp").delete();
            ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().clear().apply();
            resetLaunch();
        } catch (Throwable t) {
            Log.i(TAG, "clearCacheEx " + name(t));
        }
    }

    // ================= أدوات التشخيص =================
    private static boolean hasInternet(Context c) {
        try {
            return c.checkCallingOrSelfPermission("android.permission.INTERNET")
                    == PackageManager.PERMISSION_GRANTED;
        } catch (Throwable t) {
            return false;
        }
    }

    private static void info(String s) {
        try {
            info.add(s);
            Log.i(TAG, s);
        } catch (Throwable ignored) { }
    }

    private static void crit(String s) {
        try {
            crit.add(s);
            Log.e(TAG, s);
        } catch (Throwable ignored) { }
    }

    /** التقرير: أهم حاجة (سبب الفشل + عدّاد الفتحات + اللي اترسم) في الأول. */
    private static String buildReport() {
        StringBuilder b = new StringBuilder();
        b.append("starts=").append(starts)
                .append(" drawn=").append(drawnKey)
                .append(" picked=").append(pickedKey)
                .append('\n');
        for (int i = 0; i < crit.size(); i++) {
            b.append(crit.get(i)).append('\n');
        }
        if (!info.isEmpty()) {
            b.append("----\n");
            for (int i = 0; i < info.size(); i++) {
                b.append(info.get(i));
                if (i < info.size() - 1) b.append(" | ");
            }
        }
        return b.toString();
    }

    /** بيعرض التقرير في AlertDialog. لو فشل بيسيب الشاشة مفتوحة لحد ما تقفل الرسالة. */
    private static void showReport(final Activity act, final boolean failed) {
        final String msg = buildReport();
        Log.i(TAG, "REPORT:\n" + msg);
        if (!DEBUG || act == null) return;

        if (failed) {
            holdNav = true;
            if (ui != null && nav != null) {
                ui.removeCallbacks(nav);
                nav = null;
            }
        }

        act.runOnUiThread(new Runnable() {
            public void run() {
                try {
                    AlertDialog.Builder b = new AlertDialog.Builder(act);
                    b.setTitle(failed ? "SanadSplash DEBUG (فشل)" : "SanadSplash DEBUG (تمام)");
                    b.setMessage(msg);
                    b.setCancelable(true);
                    b.setPositiveButton("كمّل", new DialogInterface.OnClickListener() {
                        public void onClick(DialogInterface d, int w) {
                            d.dismiss();
                            if (failed) exitToNext(act);
                        }
                    });
                    b.setOnDismissListener(new DialogInterface.OnDismissListener() {
                        public void onDismiss(DialogInterface d) {
                            if (failed) exitToNext(act);
                        }
                    });
                    b.show();
                } catch (Throwable t) {
                    try {
                        String a = msg;
                        String c = "";
                        if (a.length() > 200) {
                            c = a.substring(200);
                            a = a.substring(0, 200);
                        }
                        Toast.makeText(act, a, Toast.LENGTH_LONG).show();
                        if (c.length() > 0) Toast.makeText(act, c, Toast.LENGTH_LONG).show();
                    } catch (Throwable ignored) { }
                    if (failed) exitToNext(act);
                }
            }
        });
    }

    private static String name(Throwable t) {
        if (t == null) return "null";
        return t.getClass().getSimpleName();
    }

    private static String trim(String s, int max) {
        if (s == null) return "null";
        if (s.length() <= max) return s;
        return s.substring(0, max);
    }

    private static String shortUrl(String u) {
        if (u == null) return "null";
        int i = u.lastIndexOf('/');
        return (i >= 0 && i < u.length() - 1) ? u.substring(i + 1) : u;
    }
                                        }
