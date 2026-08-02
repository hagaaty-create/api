// api/proxy.js - الخادم الوسيط لجلب الخدمات من المزود الخارجي

export default async function handler(req, res) {
    // 1. إعدادات CORS للسماح للموقع بالتواصل مع هذا الملف
    res.setHeader('Access-Control-Allow-Credentials', true);
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS,PATCH,DELETE,POST,PUT');
    res.setHeader('Access-Control-Allow-Headers', 'X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version');

    // 2. التعامل مع طلبات الاختبار المبدئية (OPTIONS)
    if (req.method === 'OPTIONS') {
        return res.status(200).end();
    }

    // 3. استقبال البيانات القادمة من المتجر
    try {
        // في Vercel، البيانات ترسل على هيئة FormData ونحتاج لقراءتها بطريقة خاصة
        const formData = await new Promise((resolve, reject) => {
            let body = '';
            req.on('data', chunk => { body += chunk; });
            req.on('end', () => resolve(body));
        });

        // تحويل البيانات المستلمة إلى كائن سهل القراءة
        const params = new URLSearchParams(formData);
        const data = Object.fromEntries(params.entries());

        // جلب رابط المزود ومفتاح الـ API من البيانات (أو من متغيرات البيئة إن وجدت)
        // بما أن المتجر يرسل الرابط كـ endpoint، سنستخدمه
        const providerUrl = data.endpoint || 'https://alragheb-store.com/api/v2';
        
        // حذف 'endpoint' من البيانات قبل إرسالها للمزود حتى لا يحدث خطأ
        delete data.endpoint;

        // 4. إرسال الطلب إلى المزود الخارجي من الخادم (هذا يتجاوز CORS تماماً)
        const response = await fetch(providerUrl, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/x-www-form-urlencoded',
            },
            body: new URLSearchParams(data)
        });

        // 5. استلام الرد من المزود وإعادته للمتجر
        const responseData = await response.json();
        
        // إرجاع الرد للمتجر بنجاح
        return res.status(200).json(responseData);

    } catch (error) {
        // 6. في حالة حدوث خطأ، سجل الخطأ ورجع كود 500
        console.error('Proxy Internal Error:', error.message);
        return res.status(500).json({ 
            error: 'فشل الاتصال بمزود الخدمة الخارجي من الخادم الوسيط', 
            details: error.message 
        });
    }
}