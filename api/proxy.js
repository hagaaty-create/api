// api/proxy.js - الخادم الوسيط لجلب الخدمات وتجاوز CORS تماماً
export default async function handler(req, res) {
    // 1. إعدادات CORS للسماح للموقع بالتواصل مع هذا الملف
    res.setHeader('Access-Control-Allow-Credentials', true);
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS,PATCH,DELETE,POST,PUT');
    res.setHeader('Access-Control-Allow-Headers', 'X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version, api-token');

    // 2. التعامل مع طلبات OPTIONS المبدئية
    if (req.method === 'OPTIONS') {
        return res.status(200).end();
    }

    try {
        let payload = {};

        // 3. قراءة البيانات المستلمة بأي صيغة كانت (JSON أو URL-encoded أو FormData)
        if (req.method === 'POST') {
            if (typeof req.body === 'object' && req.body !== null) {
                payload = req.body;
            } else if (typeof req.body === 'string') {
                try {
                    payload = JSON.parse(req.body);
                } catch (e) {
                    const params = new URLSearchParams(req.body);
                    payload = Object.fromEntries(params.entries());
                }
            }
        } else {
            // في حال كانت GET
            payload = req.query;
        }

        // 4. استخراج المتغيرات الأساسية
        // المسار المستهدف (مثال: client/api/products)
        let endpoint = payload.endpoint || payload.action || '';
        
        // إذا كان يرسل action=services بدلاً من مسار الـ API الكامل، فقم بتحويله
        if (endpoint === 'services') {
            endpoint = 'client/api/products';
        } else if (endpoint === 'profile') {
            endpoint = 'client/api/profile';
        }

        const token = payload.key || payload.token || req.headers['api-token'] || process.env.REACT_APP_API_TOKEN || '';
        const method = payload.method || 'GET';

        if (!endpoint) {
            return res.status(400).json({
                status: 'ERROR',
                message: 'مسار الـ API (endpoint) مطلوب في الطلب.'
            });
        }

        // تنظيف الرابط والدمج
        const cleanEndpoint = endpoint.startsWith('/') ? endpoint.slice(1) : endpoint;
        const targetUrl = `https://api.alragheb-store.com/${cleanEndpoint}`;

        // إعداد ترويسة الطلب
        const headers = {
            'api-token': token,
            'Content-Type': 'application/json'
        };

        const fetchOptions = {
            method: method,
            headers: headers
        };

        // إذا كان هناك جسم للطلب (في غير طلبات GET)
        if (method !== 'GET' && method !== 'HEAD' && payload.body) {
            fetchOptions.body = typeof payload.body === 'object' 
                ? JSON.stringify(payload.body) 
                : payload.body;
        }

        console.log(`[Proxy] Forwarding to: ${targetUrl} via ${method}`);

        // 5. إرسال الطلب للمزود alragheb-store.com
        const response = await fetch(targetUrl, fetchOptions);
        const responseText = await response.text();

        // محاولة فك التشفير كـ JSON، وإلا يتم إرجاعه كـ نص خام
        let responseData;
        try {
            responseData = JSON.parse(responseText);
        } catch (e) {
            responseData = { raw: responseText };
        }

        return res.status(response.status).json(responseData);

    } catch (error) {
        console.error('Proxy Internal Error:', error);
        return res.status(500).json({
            status: 'ERROR',
            message: 'فشل الاتصال بمزود الخدمة من خلال البروكسي',
            details: error.message
        });
    }
}