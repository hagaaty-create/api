// api/proxy.js - خادم وسيط لتمرير الطلبات إلى المزود الخارجي

export default async function handler(req, res) {
  // 1. إعدادات CORS للسماح لموقعك بالاتصال بهذا الملف
  res.setHeader('Access-Control-Allow-Credentials', true);
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS,PATCH,DELETE,POST,PUT');
  res.setHeader('Access-Control-Allow-Headers', 'X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version');

  // 2. التعامل مع طلبات Preflight (OPTIONS) التي يرسلها المتصفح
  if (req.method === 'OPTIONS') {
    res.status(200).end();
    return;
  }

  // 3. استقبال البيانات من الواجهة الأمامية (Frontend)
  try {
    // رابط المزود الذي وضعته في إعدادات حاجاتي
    const providerUrl = req.body.endpoint || 'https://alragheb-store.com/api/v2';
    const formData = req.body;

    // 4. إرسال الطلب إلى المزود الخارجي من الخادم (وليس من المتصفح)
    // هذا يتجاوز مشكلة CORS تماماً
    const response = await fetch(providerUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams(formData)
    });

    // 5. استلام الرد من المزود وإعادته للمتصفح
    const data = await response.json();
    res.status(200).json(data);

  } catch (error) {
    // 6. في حالة حدوث خطأ في الاتصال
    console.error('Proxy Error:', error.message);
    res.status(500).json({ error: 'فشل الاتصال بمزود الخدمة الخارجي', details: error.message });
  }
}