document.addEventListener("DOMContentLoaded", () => {
    let currentCategoryId = 0; // Legacy
    let selectedService = null;
    let currentUser = null; // { email, role, balance, name }
    let currentAuthMode = "login";
    let editingUserId = null;

    // --- State Management for 4-Level Store Navigation ---
    window.currentStoreLevel = 1;
    window.selectedStoreCategory = null; // e.g. "شحن الألعاب"
    window.selectedStoreSubCategory = null; // e.g. "ببجي موبايل - PUBG Mobile"
    window.selectedStoreShippingType = null; // e.g. "ببجي عالمية شحن يدوي"
    let storedServices = localStorage.getItem("hagaaty_services");
    if (storedServices) {
        try { window.SERVICES_DATA = JSON.parse(storedServices); } catch(e) {}
    } else {
        localStorage.setItem("hagaaty_services", JSON.stringify(SERVICES_DATA));
    }

    let ordersList = JSON.parse(localStorage.getItem("hagaaty_orders")) || [];
    let depositsList = JSON.parse(localStorage.getItem("hagaaty_deposits")) || [];
    let ticketsList = JSON.parse(localStorage.getItem("hagaaty_tickets")) || [];

    let usersList = JSON.parse(localStorage.getItem("hagaaty_users")) || [
        { id: 1, name: "مشرف النظام الأدمن", email: "admin@gmail.com", balance: 0.00, role: "الأدمن العام" }
    ];

    function saveState() {
        localStorage.setItem("hagaaty_services", JSON.stringify(SERVICES_DATA));
        localStorage.setItem("hagaaty_orders", JSON.stringify(ordersList));
        localStorage.setItem("hagaaty_deposits", JSON.stringify(depositsList));
        localStorage.setItem("hagaaty_tickets", JSON.stringify(ticketsList));
        localStorage.setItem("hagaaty_users", JSON.stringify(usersList));
    }

    // DOM Elements
    const categoriesGrid = document.getElementById("categoriesGrid");
    const servicesGrid = document.getElementById("servicesGrid");
    const searchInput = document.getElementById("searchInput");
    const sectionTitle = document.getElementById("sectionTitle");
    const userBalanceEl = document.getElementById("userBalance");
    const userPanelBalance = document.getElementById("userPanelBalance");

    // Views
    const views = {
        store: document.getElementById("storeView"),
        user: document.getElementById("userView"),
        admin: document.getElementById("adminView")
    };

    const navLinks = {
        store: document.getElementById("navStoreLink"),
        user: document.getElementById("navUserLink"),
        admin: document.getElementById("navAdminLink")
    };

    // Header Auth Elements
    const loginBtnNav = document.getElementById("loginBtnNav");
    const userProfileArea = document.getElementById("userProfileArea");
    const userAccountEmail = document.getElementById("userAccountEmail");
    const balanceBadge = document.getElementById("balanceBadge");

    // Modals
    const authModal = document.getElementById("authModal");
    const orderModal = document.getElementById("orderModal");
    const aboutModal = document.getElementById("aboutModal");
    const serviceFormModal = document.getElementById("serviceFormModal");
    const editBalanceModal = document.getElementById("editBalanceModal");
    const confirmOrderBtn = document.getElementById("confirmOrderBtn");

    // View Switcher
    window.switchView = function(viewName) {
        if (viewName === 'admin' && (!currentUser || currentUser.email.toLowerCase() !== 'admin@gmail.com')) {
            alert("🔒 غير مسموح بالدخول! لوحة الأدمن مخصصة للمشرف (admin@gmail.com) فقط.");
            openAuthModal();
            return;
        }

        if (viewName === 'user' && !currentUser) {
            alert("🔑 يرجى تسجيل الدخول أولاً للوصول للوحة المستخدم.");
            openAuthModal();
            return;
        }

        Object.keys(views).forEach(v => {
            if (views[v]) {
                if (v === viewName) {
                    views[v].style.display = (v === 'store') ? 'block' : 'grid';
                    views[v].classList.add("active");
                } else {
                    views[v].style.display = 'none';
                    views[v].classList.remove("active");
                }
            }
            if (navLinks[v]) {
                if (v === viewName) navLinks[v].classList.add("active");
                else navLinks[v].classList.remove("active");
            }
        });

        if (viewName === 'user') renderUserPortalTables();
        if (viewName === 'admin') renderAdminPortalTables();
    };

    // Tab Switcher inside Portals
    window.switchTab = function(portal, tabId, btnElement) {
        const portalEl = (portal === 'user') ? views.user : views.admin;
        if (!portalEl) return;

        portalEl.querySelectorAll(".tab-pane").forEach(pane => pane.classList.remove("active"));
        portalEl.querySelectorAll(".sidebar-btn").forEach(btn => btn.classList.remove("active"));

        const targetPane = document.getElementById(tabId);
        if (targetPane) targetPane.classList.add("active");
        if (btnElement) btnElement.classList.add("active");
    };

    // Auth Modal Handlers
    window.openAuthModal = function() {
        if (authModal) authModal.classList.add("active");
    };

    window.switchAuthTab = function(mode) {
        currentAuthMode = mode;
        const tabLoginBtn = document.getElementById("tabLoginBtn");
        const tabRegisterBtn = document.getElementById("tabRegisterBtn");
        const fullNameGroup = document.getElementById("fullNameGroup");
        const authModalTitle = document.getElementById("authModalTitle");
        const authSubmitBtn = document.getElementById("authSubmitBtn");

        if (mode === "login") {
            tabLoginBtn.className = "btn-btn btn-primary";
            tabRegisterBtn.className = "btn-btn btn-outline";
            fullNameGroup.style.display = "none";
            authModalTitle.innerHTML = `<i class="fas fa-lock" style="color: var(--accent-cyan);"></i> تسجيل الدخول لحسابك`;
            authSubmitBtn.innerHTML = `<i class="fas fa-sign-in-alt"></i> الدخول الآن`;
        } else {
            tabRegisterBtn.className = "btn-btn btn-primary";
            tabLoginBtn.className = "btn-btn btn-outline";
            fullNameGroup.style.display = "block";
            authModalTitle.innerHTML = `<i class="fas fa-user-plus" style="color: var(--accent-cyan);"></i> إنشاء حساب جديد في حاجاتي`;
            authSubmitBtn.innerHTML = `<i class="fas fa-user-check"></i> إنشاء الحساب`;
        }
    };

    // خريطة رسائل خطأ Firebase بالعربية
    const FIREBASE_ERRORS = {
        'auth/user-not-found':       '❌ البريد الإلكتروني غير مسجل في النظام.',
        'auth/wrong-password':       '❌ كلمة المرور غير صحيحة. حاول مجدداً.',
        'auth/invalid-email':        '❌ صيغة البريد الإلكتروني غير صحيحة.',
        'auth/email-already-in-use': '❌ البريد الإلكتروني مستخدم بالفعل. جرب تسجيل الدخول.',
        'auth/weak-password':        '❌ كلمة المرور ضعيفة جداً. استخدم 6 أحرف على الأقل.',
        'auth/too-many-requests':    '⚠️ تم حظر الدخول مؤقتاً بسبب كثرة المحاولات. انتظر قليلاً.',
        'auth/network-request-failed': '❌ فشل الاتصال بالإنترنت. تحقق من الشبكة.',
        'auth/invalid-credential':   '❌ الإيميل أو كلمة المرور غير صحيحة.',
    };

    window.handleAuthSubmit = async function(e) {
        e.preventDefault();
        const email    = document.getElementById("authEmail").value.trim();
        const password = document.getElementById("authPassword").value;
        const fullName = document.getElementById("authFullName")?.value.trim() || "مستخدم حاجاتي";
        const submitBtn = document.getElementById("authSubmitBtn");
        const errorEl   = document.getElementById("authErrorMsg");

        if (!email || !password) return;

        // إذا Firebase غير محمل، أوقف العملية كلياً
        if (typeof auth === 'undefined' || !auth) {
            if (errorEl) errorEl.textContent = '❌ خطأ في تحميل نظام المصادقة. يرجى تحديث الصفحة.';
            return;
        }

        // تفعيل حالة التحميل
        if (submitBtn) { submitBtn.disabled = true; submitBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> جاري التحقق...'; }
        if (errorEl) errorEl.textContent = '';

        try {
            let firebaseUser;
            if (currentAuthMode === "login") {
                const result = await auth.signInWithEmailAndPassword(email, password);
                firebaseUser = result.user;
            } else {
                const result = await auth.createUserWithEmailAndPassword(email, password);
                firebaseUser = result.user;
                if (firebaseUser) await firebaseUser.updateProfile({ displayName: fullName });
            }

            // نجاح Firebase → تسجيل أو تحديث المستخدم محلياً
            const isAdmin = (email.toLowerCase() === "admin@gmail.com");
            let existingUser = usersList.find(u => u.email.toLowerCase() === email.toLowerCase());

            if (!existingUser) {
                existingUser = {
                    id: usersList.length + 1,
                    name: isAdmin ? "مشرف النظام الأدمن" : (firebaseUser.displayName || fullName),
                    email: email,
                    balance: 0.00,
                    role: isAdmin ? "الأدمن العام" : "عميل حاجاتي"
                };
                usersList.push(existingUser);
                saveState();
            }

            currentUser = existingUser;
            updateHeaderAuthState();
            if (authModal) authModal.classList.remove("active");

            if (isAdmin) {
                alert('🛡️ أهلاً بك يا مشرف النظام! تم تسجيل دخول الأدمن بنجاح.');
                switchView('admin');
            } else {
                alert(`🎉 أهلاً بك ${currentUser.name} في منصة حاجاتي HAGAATY!`);
                switchView('user');
            }

        } catch (firebaseErr) {
            // ❌ رفض الدخول - لا Fallback على الإطلاق
            console.error('Firebase Auth Error:', firebaseErr.code, firebaseErr.message);
            const arabicMsg = FIREBASE_ERRORS[firebaseErr.code] || `❌ فشل تسجيل الدخول: ${firebaseErr.message}`;
            if (errorEl) {
                errorEl.textContent = arabicMsg;
                errorEl.style.display = 'block';
            } else {
                alert(arabicMsg);
            }
        } finally {
            if (submitBtn) {
                submitBtn.disabled = false;
                submitBtn.innerHTML = currentAuthMode === 'login'
                    ? '<i class="fas fa-sign-in-alt"></i> الدخول الآن'
                    : '<i class="fas fa-user-check"></i> إنشاء الحساب';
            }
        }
    };

    window.logoutUser = function() {
        if (typeof auth !== 'undefined' && auth) {
            auth.signOut().catch(() => {});
        }
        currentUser = null;
        updateHeaderAuthState();
        switchView("store");
        alert("تم تسجيل الخروج بنجاح.");
    };

    // ─── حفظ وتحميل إعدادات أرقام التحويل (للأدمن) ────────────────────────
    window.savePaymentSettings = function() {
        const sham    = document.getElementById('adminPaySham')?.value.trim()    || '';
        const usdt    = document.getElementById('adminPayUsdt')?.value.trim()    || '';
        const paysera = document.getElementById('adminPayPaysera')?.value.trim() || '';
        const notes   = document.getElementById('adminPayNotes')?.value.trim()   || '';

        if (!sham && !usdt && !paysera) {
            alert('⚠️ يرجى إدخال رقم واحد على الأقل (شام كاش أو USDT أو Paysera).');
            return;
        }

        if (sham)    localStorage.setItem('hagaaty_pay_sham',    sham);
        if (usdt)    localStorage.setItem('hagaaty_pay_usdt',    usdt);
        if (paysera) localStorage.setItem('hagaaty_pay_paysera', paysera);
        if (notes)   localStorage.setItem('hagaaty_pay_notes',   notes);

        logAdminMessage(`[إعدادات الدفع] ✔ تم حفظ أرقام التحويل بنجاح. (شام: ${sham || 'بدون'} | USDT: ${usdt || 'بدون'})`);
        alert('✅ تم حفظ أرقام التحويل بنجاح! ستظهر للعملاء فوراً في صفحة الشحن.');
    };

    function loadPaymentSettings() {
        const sham    = localStorage.getItem('hagaaty_pay_sham')    || '';
        const usdt    = localStorage.getItem('hagaaty_pay_usdt')    || '';
        const paysera = localStorage.getItem('hagaaty_pay_paysera') || '';
        const notes   = localStorage.getItem('hagaaty_pay_notes')   || '';
        if (document.getElementById('adminPaySham'))    document.getElementById('adminPaySham').value    = sham;
        if (document.getElementById('adminPayUsdt'))    document.getElementById('adminPayUsdt').value    = usdt;
        if (document.getElementById('adminPayPaysera')) document.getElementById('adminPayPaysera').value = paysera;
        if (document.getElementById('adminPayNotes'))   document.getElementById('adminPayNotes').value   = notes;
    }

    function updateHeaderAuthState() {
        if (!currentUser) {
            if (loginBtnNav) loginBtnNav.style.display = "flex";
            if (userProfileArea) userProfileArea.style.display = "none";
            if (balanceBadge) balanceBadge.style.display = "none";
            if (navLinks.admin) navLinks.admin.style.display = "none";
            if (navLinks.user) navLinks.user.style.display = "none";
        } else {
            if (loginBtnNav) loginBtnNav.style.display = "none";
            if (userProfileArea) userProfileArea.style.display = "flex";
            if (userAccountEmail) userAccountEmail.textContent = currentUser.email;

            if (currentUser.email.toLowerCase() === "admin@gmail.com") {
                if (navLinks.admin) navLinks.admin.style.display = "flex";
                if (navLinks.user) navLinks.user.style.display = "none";
                if (balanceBadge) balanceBadge.style.display = "none";
            } else {
                if (navLinks.admin) navLinks.admin.style.display = "none";
                if (navLinks.user) navLinks.user.style.display = "flex";
                if (balanceBadge) balanceBadge.style.display = "flex";
                if (userBalanceEl) userBalanceEl.textContent = `$${currentUser.balance.toFixed(2)}`;
                if (userPanelBalance) userPanelBalance.textContent = `$${currentUser.balance.toFixed(2)}`;
            }

            const userPortalEmailDisplay = document.getElementById("userPortalEmailDisplay");
            const profileEmailInput = document.getElementById("profileEmailInput");
            const profileNameInput = document.getElementById("profileNameInput");
            if (userPortalEmailDisplay) userPortalEmailDisplay.textContent = currentUser.email;
            if (profileEmailInput) profileEmailInput.value = currentUser.email;
            if (profileNameInput) profileNameInput.value = currentUser.name;
        }
    }

    // ============================================================
    // 🌐 NAVIGATION & 4-LEVEL DRILL-DOWN RENDERING
    // ============================================================

    window.currentStoreLevel = 1;
    window.selectedStoreCategory = null;
    window.selectedStoreSubCategory = null;
    window.selectedStoreShippingType = null;

    window.goToLevel = function(level, param = null) {
        window.currentStoreLevel = level;
        const dynamicGrid = document.getElementById('storeDynamicGrid');
        const bc = document.getElementById('storeBreadcrumb');
        const bcL2 = document.getElementById('bcLevel2');
        const bcL2Text = document.getElementById('bcLevel2Text');
        const bcL3 = document.getElementById('bcLevel3');
        const bcL3Text = document.getElementById('bcLevel3Text');
        const bcL4 = document.getElementById('bcLevel4');
        const bcL4Text = document.getElementById('bcLevel4Text');
        
        const secTitle = document.getElementById('sectionTitle');
        const secSubtitle = document.getElementById('sectionSubtitle');

        if (!dynamicGrid) return;
        dynamicGrid.innerHTML = '';

        if (level === 1) {
            window.selectedStoreCategory = null;
            window.selectedStoreSubCategory = null;
            window.selectedStoreShippingType = null;
            
            bc.style.display = 'none';
            bcL2.style.display = 'none';
            bcL3.style.display = 'none';
            bcL4.style.display = 'none';
            
            secTitle.innerHTML = '<i class="fas fa-th-large"></i> الأقسام الرئيسية';
            secSubtitle.innerHTML = '<i class="fas fa-bolt" style="color: var(--accent-gold);"></i> اختر القسم المناسب لك';
            
            renderLevel1_Categories();
        } 
        else if (level === 2) {
            if (param) window.selectedStoreCategory = param;
            window.selectedStoreSubCategory = null;
            window.selectedStoreShippingType = null;
            
            bc.style.display = 'flex';
            bcL2.style.display = 'block';
            bcL2Text.textContent = window.selectedStoreCategory;
            bcL3.style.display = 'none';
            bcL4.style.display = 'none';
            
            secTitle.innerHTML = `<i class="fas fa-gamepad"></i> قسم ${window.selectedStoreCategory}`;
            secSubtitle.innerHTML = '<i class="fas fa-hand-pointer" style="color: var(--accent-cyan);"></i> اختر اللعبة أو الخدمة الفرعية';
            
            renderLevel2_SubCategories();
        }
        else if (level === 3) {
            if (param) window.selectedStoreSubCategory = param;
            window.selectedStoreShippingType = null;
            
            bc.style.display = 'flex';
            bcL2.style.display = 'block';
            bcL3.style.display = 'block';
            bcL3Text.textContent = window.selectedStoreSubCategory;
            bcL4.style.display = 'none';
            
            secTitle.innerHTML = `<i class="fas fa-layer-group"></i> طرق شحن ${window.selectedStoreSubCategory}`;
            secSubtitle.innerHTML = '<i class="fas fa-truck-fast" style="color: var(--accent-gold);"></i> اختر طريقة الشحن المناسبة';
            
            renderLevel3_ShippingTypes();
        }
        else if (level === 4) {
            if (param) window.selectedStoreShippingType = param;
            
            bc.style.display = 'flex';
            bcL2.style.display = 'block';
            bcL3.style.display = 'block';
            bcL4.style.display = 'block';
            bcL4Text.textContent = window.selectedStoreShippingType;
            
            secTitle.innerHTML = `<i class="fas fa-box-open"></i> باقات ${window.selectedStoreShippingType}`;
            secSubtitle.innerHTML = '<i class="fas fa-shopping-cart" style="color: var(--accent-green);"></i> اختر الباقة المطلوبة لإتمام الشراء';
            
            renderLevel4_Products();
        }
    };

    function renderLevel1_Categories() {
        const dynamicGrid = document.getElementById('storeDynamicGrid');
        if (!dynamicGrid) return;

        const categoriesMap = new Map();
        SERVICES_DATA.forEach(srv => {
            if (srv.available) {
                if (!categoriesMap.has(srv.categoryName)) {
                    categoriesMap.set(srv.categoryName, { name: srv.categoryName, count: 0, image: srv.image });
                }
                categoriesMap.get(srv.categoryName).count++;
            }
        });

        if (categoriesMap.size === 0) {
            dynamicGrid.innerHTML = `<div style="grid-column: 1/-1; text-align: center; padding: 50px; color: var(--text-muted);">لا توجد أقسام متاحة حالياً.</div>`;
            return;
        }

        dynamicGrid.innerHTML = Array.from(categoriesMap.values()).map(cat => `
            <div class="service-card" style="cursor: pointer; text-align: center;" onclick="goToLevel(2, '${cat.name.replace(/'/g, "\\'")}')">
                <div class="card-img-wrapper" style="height: 150px;">
                    <img src="${cat.image}" alt="${cat.name}" class="card-img" />
                </div>
                <div class="card-body">
                    <h3 class="card-title" style="font-size: 18px; margin: 10px 0;">${cat.name}</h3>
                    <div style="color: var(--accent-cyan); font-size: 13px;">${cat.count} خدمة فرعية متاح</div>
                    <button class="btn-buy" style="margin-top: 15px; width: 100%; justify-content: center;">
                        تصفح القسم <i class="fas fa-arrow-left" style="margin-right: 5px;"></i>
                    </button>
                </div>
            </div>
        `).join("");
    }

    function renderLevel2_SubCategories() {
        const dynamicGrid = document.getElementById('storeDynamicGrid');
        const items = SERVICES_DATA.filter(s => s.available && s.categoryName === window.selectedStoreCategory);
        
        const subCatsMap = new Map();
        items.forEach(srv => {
            if (!subCatsMap.has(srv.subCategory)) {
                subCatsMap.set(srv.subCategory, { name: srv.subCategory, count: 0, image: srv.image });
            }
            subCatsMap.get(srv.subCategory).count++;
        });

        dynamicGrid.innerHTML = Array.from(subCatsMap.values()).map(sub => `
            <div class="service-card" style="cursor: pointer; text-align: center; background: rgba(20,25,40,0.8); border: 1px solid var(--border-glow);" onclick="goToLevel(3, '${sub.name.replace(/'/g, "\\'")}')">
                <div class="card-img-wrapper" style="height: 140px; border-radius: 50%; width: 140px; margin: 20px auto 10px; overflow: hidden; border: 3px solid rgba(0, 242, 254, 0.3);">
                    <img src="${sub.image}" alt="${sub.name}" class="card-img" style="height: 100%; object-fit: cover;" />
                </div>
                <div class="card-body" style="padding-top: 0;">
                    <h3 class="card-title" style="font-size: 18px; margin-bottom: 5px; color: #fff;">${sub.name}</h3>
                    <div style="color: var(--text-secondary); font-size: 13px; margin-bottom: 15px;">يحتوي ${sub.count} باقة متوفرة</div>
                </div>
            </div>
        `).join("");
    }

    function renderLevel3_ShippingTypes() {
        const dynamicGrid = document.getElementById('storeDynamicGrid');
        const items = SERVICES_DATA.filter(s => s.available && s.categoryName === window.selectedStoreCategory && s.subCategory === window.selectedStoreSubCategory);
        
        const typesMap = new Map();
        items.forEach(srv => {
            const typeName = srv.shippingType || srv.subCategory;
            if (!typesMap.has(typeName)) {
                typesMap.set(typeName, { name: typeName, count: 0, image: srv.image });
            }
            typesMap.get(typeName).count++;
        });

        dynamicGrid.innerHTML = Array.from(typesMap.values()).map(type => `
            <div class="service-card" style="cursor: pointer;" onclick="goToLevel(4, '${type.name.replace(/'/g, "\\'")}')">
                <div class="card-body" style="text-align: center; padding: 30px 20px;">
                    <i class="fas fa-shipping-fast" style="font-size: 40px; color: var(--accent-gold); margin-bottom: 15px;"></i>
                    <h3 class="card-title" style="font-size: 18px; color: var(--accent-cyan);">${type.name}</h3>
                    <div style="color: var(--text-muted); font-size: 13px; margin-top: 10px;">${type.count} منتجات متاحة</div>
                    <button class="btn-buy" style="margin-top: 20px; width: 100%; justify-content: center; background: rgba(0, 242, 254, 0.1); color: var(--accent-cyan);">
                        عرض المنتجات
                    </button>
                </div>
            </div>
        `).join("");
    }

    function renderLevel4_Products() {
        const dynamicGrid = document.getElementById('storeDynamicGrid');
        const items = SERVICES_DATA.filter(s => 
            s.available && 
            s.categoryName === window.selectedStoreCategory && 
            s.subCategory === window.selectedStoreSubCategory && 
            (s.shippingType || s.subCategory) === window.selectedStoreShippingType
        );

        if (items.length === 0) {
            dynamicGrid.innerHTML = `<div style="grid-column: 1/-1; text-align: center; padding: 50px;">عذراً، لا توجد باقات متوفرة حالياً في هذا القسم.</div>`;
            return;
        }

        dynamicGrid.innerHTML = items.map(srv => `
            <div class="service-card">
                <div class="card-img-wrapper" style="height: 120px;">
                    <img src="${srv.image}" alt="${srv.productName}" class="card-img" />
                    <span class="card-badge">${srv.badge}</span>
                </div>
                <div class="card-body">
                    <span class="card-category">${srv.shippingType || srv.subCategory}</span>
                    <h3 class="card-title" style="font-size: 16px;">${srv.productName || srv.name}</h3>
                    <div class="card-info" style="margin-top: 5px;">
                        <i class="far fa-clock"></i>
                        <span>${srv.deliveryTime}</span>
                    </div>
                    <div class="card-footer" style="margin-top: 15px;">
                        <div class="card-price">
                            <span class="current-price">$${parseFloat(srv.price).toFixed(2)}</span>
                            ${srv.oldPrice ? `<span class="old-price">$${parseFloat(srv.oldPrice).toFixed(2)}</span>` : ''}
                        </div>
                        <button class="btn-buy" onclick="openOrderModal(${srv.id})">
                            <i class="fas fa-shopping-cart"></i> شراء
                        </button>
                    </div>
                </div>
            </div>
        `).join("");
    }

    function renderSearchResults(items) {
        const dynamicGrid = document.getElementById('storeDynamicGrid');
        if (!dynamicGrid) return;
        
        if (items.length === 0) {
            dynamicGrid.innerHTML = `
                <div style="grid-column: 1/-1; text-align: center; padding: 50px; color: var(--text-muted);">
                    <i class="fas fa-search-minus" style="font-size: 48px; margin-bottom: 16px;"></i>
                    <p>لا توجد خدمات مطابقة لبحثك في حاجاتي...</p>
                </div>
            `;
            return;
        }

        dynamicGrid.innerHTML = items.map(srv => `
            <div class="service-card">
                <div class="card-img-wrapper" style="height: 120px;">
                    <img src="${srv.image}" alt="${srv.name}" class="card-img" />
                    <span class="card-badge">${srv.badge}</span>
                </div>
                <div class="card-body">
                    <span class="card-category">${srv.subCategory || srv.categoryName}</span>
                    <h3 class="card-title" style="font-size: 15px;">${srv.name}</h3>
                    <div class="card-footer" style="margin-top: 15px;">
                        <div class="card-price">
                            <span class="current-price">$${parseFloat(srv.price).toFixed(2)}</span>
                        </div>
                        <button class="btn-buy" onclick="openOrderModal(${srv.id})">
                            طلب الخدمة
                        </button>
                    </div>
                </div>
            </div>
        `).join("");
    }

    function filterServices() {
        const query = searchInput ? searchInput.value.trim().toLowerCase() : "";
        if (query === "") {
            goToLevel(window.currentStoreLevel || 1, 
                window.currentStoreLevel === 2 ? window.selectedStoreCategory :
                window.currentStoreLevel === 3 ? window.selectedStoreSubCategory :
                window.currentStoreLevel === 4 ? window.selectedStoreShippingType : null);
        } else {
            document.getElementById('storeBreadcrumb').style.display = 'none';
            document.getElementById('storeSectionHeader').style.display = 'none';
            
            const filtered = SERVICES_DATA.filter(srv => 
                srv.available && (
                srv.name.toLowerCase().includes(query) || 
                (srv.categoryName && srv.categoryName.toLowerCase().includes(query)) ||
                (srv.subCategory && srv.subCategory.toLowerCase().includes(query))
            ));
            renderSearchResults(filtered);
        }
    }

    function renderCategories() {
        if (!categoriesGrid) return;
        categoriesGrid.innerHTML = CATEGORIES_LIST.map(cat => `
            <div class="category-chip ${cat.id === currentCategoryId ? 'active' : ''}" data-id="${cat.id}">
                <i class="fas ${cat.icon}"></i>
                <span>${cat.name}</span>
                <span class="category-count">${cat.count}</span>
            </div>
        `).join("");

        document.querySelectorAll(".category-chip").forEach(chip => {
            chip.addEventListener("click", () => {
                currentCategoryId = parseInt(chip.getAttribute("data-id"));
                renderCategories();
                filterServices();
            });
        });
    }

    function renderServices(items) {
        if (!servicesGrid) return;
        if (items.length === 0) {
            servicesGrid.innerHTML = `
                <div style="grid-column: 1/-1; text-align: center; padding: 50px; color: var(--text-muted);">
                    <i class="fas fa-search-minus" style="font-size: 48px; margin-bottom: 16px;"></i>
                    <p>لا توجد خدمات مطابقة لبحثك في حاجاتي (HAGAATY)...</p>
                </div>
            `;
            return;
        }

        // Group items by subCategory
        const grouped = {};
        items.forEach(srv => {
            const sub = srv.subCategory || srv.categoryName || 'خدمات عامة';
            if (!grouped[sub]) grouped[sub] = [];
            grouped[sub].push(srv);
        });

        let html = '';
        for (const [sub, subItems] of Object.entries(grouped)) {
            html += `
                <div style="grid-column: 1/-1; margin-top: 15px; margin-bottom: 10px; padding-bottom: 8px; border-bottom: 1px solid var(--border-glow);">
                    <h3 style="color: var(--text-light); font-size: 18px; font-weight: bold;">
                        <i class="fas fa-layer-group" style="color: var(--accent-cyan); margin-left: 5px;"></i> ${sub}
                    </h3>
                </div>
            `;
            html += subItems.map(srv => `
                <div class="service-card">
                    <div class="card-img-wrapper">
                        <img src="${srv.image}" alt="${srv.name}" class="card-img" />
                        <span class="card-badge">${srv.badge}</span>
                    </div>
                    <div class="card-body">
                        <span class="card-category">${srv.categoryName}</span>
                        <h3 class="card-title">${srv.name}</h3>
                        <div class="card-info">
                            <i class="far fa-clock"></i>
                            <span>${srv.deliveryTime}</span>
                        </div>
                        <div class="card-footer">
                            <div class="card-price">
                                <span class="current-price">$${parseFloat(srv.price).toFixed(2)}</span>
                                ${srv.oldPrice ? `<span class="old-price">$${parseFloat(srv.oldPrice).toFixed(2)}</span>` : ''}
                            </div>
                            <button class="btn-buy" onclick="openOrderModal(${srv.id})">
                                <i class="fas fa-bolt"></i> طلب الخدمة
                            </button>
                        </div>
                    </div>
                </div>
            `).join("");
        }

        servicesGrid.innerHTML = html;
    }

    function filterServices() {
        const query = searchInput ? searchInput.value.toLowerCase().trim() : "";
        let filtered = SERVICES_DATA.filter(srv => {
            const matchesCat = currentCategoryId === 0 || srv.categoryId === currentCategoryId;
            const matchesQuery = srv.name.toLowerCase().includes(query) || srv.categoryName.toLowerCase().includes(query);
            return matchesCat && matchesQuery;
        });

        const activeCatObj = CATEGORIES_LIST.find(c => c.id === currentCategoryId);
        if (sectionTitle && activeCatObj) {
            sectionTitle.innerHTML = `<i class="fas ${activeCatObj.icon}"></i> ${activeCatObj.name}`;
        }
        renderServices(filtered);
    }

    window.openOrderModal = function(serviceId) {
        if (!currentUser) {
            alert("🔑 يرجى تسجيل الدخول أولاً لتتمكن من إتمام طلب الخدمة.");
            openAuthModal();
            return;
        }

        selectedService = SERVICES_DATA.find(s => s.id === serviceId);
        if (!selectedService) return;

        modalServiceName.textContent = selectedService.name;
        modalInputLabel.textContent = selectedService.inputLabel;
        modalInput.placeholder = selectedService.inputPlaceholder || "أدخل البيانات المطلوبة...";
        modalInput.value = "";
        modalDelivery.textContent = selectedService.deliveryTime;
        modalPrice.textContent = `$${parseFloat(selectedService.price).toFixed(2)}`;

        orderModal.classList.add("active");
    };

    document.querySelectorAll(".btn-close, .modal-overlay").forEach(el => {
        el.addEventListener("click", (e) => {
            if (e.target === el || el.classList.contains("btn-close")) {
                if (orderModal) orderModal.classList.remove("active");
                if (aboutModal) aboutModal.classList.remove("active");
                if (authModal) authModal.classList.remove("active");
                if (serviceFormModal) serviceFormModal.classList.remove("active");
                if (editBalanceModal) editBalanceModal.classList.remove("active");
            }
        });
    });

    const navAboutLink = document.getElementById("navAboutLink");
    if (navAboutLink && aboutModal) {
        navAboutLink.addEventListener("click", (e) => {
            e.preventDefault();
            aboutModal.classList.add("active");
        });
    }

    if (confirmOrderBtn) {
        confirmOrderBtn.addEventListener("click", async () => {
            const val = modalInput.value.trim();
            if (!val) {
                alert("يرجى إدخال البيانات المطلوبة لإكمال الطلب!");
                return;
            }

            if (currentUser.balance < selectedService.price) {
                alert("عفواً، رصيدك في منصة حاجاتي HAGAATY غير كافٍ. يرجى إيداع رصيد بالمحفظة أولاً.");
                return;
            }

            currentUser.balance -= selectedService.price;
            saveState();
            updateHeaderAuthState();

            const newOrder = {
                id: Math.floor(8900 + Math.random() * 1000),
                serviceName: selectedService.name,
                accountData: val,
                price: parseFloat(selectedService.price),
                date: new Date().toISOString().split("T")[0],
                status: "قيد المعالجة",
                clientEmail: currentUser.email,
                clientName: currentUser.name
            };
            ordersList.unshift(newOrder);
            saveState();

            logAdminMessage(`[طلب جديد - HAGAATY] تم استقبال طلب جديد رقم #${newOrder.id} للخدمة ${selectedService.name}`);

            const apiEndpoint = document.getElementById("apiEndpoint") ? document.getElementById("apiEndpoint").value.trim() : "";
            const apiKey = document.getElementById("apiKeyInput") ? document.getElementById("apiKeyInput").value.trim() : "";

            if (apiEndpoint && apiKey) {
                logAdminMessage(`[إرسال API] جاري إرسال الطلب #${newOrder.id} إلى سيرفر المزود عبر البروكسي...`);
                try {
                    const orderUuid = 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c) {
                        var r = Math.random() * 16 | 0, v = c == 'x' ? r : (r & 0x3 | 0x8);
                        return v.toString(16);
                    });

                    const targetEndpoint = `client/api/newOrder/${selectedService.id}/params?qty=1&playerId=${encodeURIComponent(val)}&order_uuid=${orderUuid}`;

                    const res = await fetch(apiEndpoint, { 
                        method: "POST", 
                        headers: {
                            'Content-Type': 'application/json'
                        },
                        body: JSON.stringify({
                            endpoint: targetEndpoint,
                            token: apiKey,
                            method: 'GET'
                        }) 
                    });
                    
                    const resData = await res.json();
                    logAdminMessage(`[استجابة API المزود] تم الرد بنجاح: ${JSON.stringify(resData)}`);
                    
                    if (resData && resData.status === 'OK' && resData.data) {
                        newOrder.status = resData.data.status === 'accept' ? 'مكتمل' : resData.data.status === 'reject' ? 'ملغى' : 'قيد المعالجة';
                        newOrder.providerOrderId = resData.data.order_id;
                        saveState();
                        logAdminMessage(`[تحديث حالة الطلب] تم إسناد الحالة من السيرفر: ${newOrder.status}`);
                    }
                } catch(err) {
                    logAdminMessage(`[تنبيه API] يتعذر الاتصال بالمزود مباشرة: ${err.message}. تم تحويل الطلب للمعالجة الداخلية.`);
                }
            }

            alert(`✅ تم إرسال طلبك بنجاح عبر منصة حاجاتي HAGAATY! \nرقم الطلب: #${newOrder.id}\nالخدمة: ${selectedService.name}\nالحالة: جاري المعالجة التلقائية.`);
            orderModal.classList.remove("active");
        });
    }

    window.openAddServiceModal = function() {
        document.getElementById("serviceFormId").value = "";
        document.getElementById("serviceFormName").value = "";
        document.getElementById("serviceFormCategory").value = "1";
        document.getElementById("serviceFormBadge").value = "حصري";
        document.getElementById("serviceFormPrice").value = "";
        document.getElementById("serviceFormOldPrice").value = "";
        document.getElementById("serviceFormDelivery").value = "فوري تلقائي";
        document.getElementById("serviceFormImage").value = "https://images.unsplash.com/photo-1542751371-adc38448a05e?w=500&auto=format&fit=crop&q=60";
        document.getElementById("serviceFormInputLabel").value = "معرّف الحساب / Player ID";

        document.getElementById("serviceModalTitle").innerHTML = `<i class="fas fa-plus-circle" style="color: var(--accent-cyan);"></i> إضافة خدمة جديدة في HAGAATY`;
        serviceFormModal.classList.add("active");
    };

    window.openEditServiceModal = function(serviceId) {
        const srv = SERVICES_DATA.find(s => s.id === serviceId);
        if (!srv) return;

        document.getElementById("serviceFormId").value = srv.id;
        document.getElementById("serviceFormName").value = srv.name;
        document.getElementById("serviceFormCategory").value = srv.categoryId;
        document.getElementById("serviceFormBadge").value = srv.badge || "حصري";
        document.getElementById("serviceFormPrice").value = srv.price;
        document.getElementById("serviceFormOldPrice").value = srv.oldPrice || "";
        document.getElementById("serviceFormDelivery").value = srv.deliveryTime || "فوري";
        document.getElementById("serviceFormImage").value = srv.image;
        document.getElementById("serviceFormInputLabel").value = srv.inputLabel;

        document.getElementById("serviceModalTitle").innerHTML = `<i class="fas fa-edit" style="color: var(--accent-cyan);"></i> تعديل بيانات الخدمة #${srv.id}`;
        serviceFormModal.classList.add("active");
    };

    window.handleSaveService = function(e) {
        e.preventDefault();
        const idVal = document.getElementById("serviceFormId").value;
        const name = document.getElementById("serviceFormName").value.trim();
        const catId = parseInt(document.getElementById("serviceFormCategory").value);
        const badge = document.getElementById("serviceFormBadge").value.trim();
        const price = parseFloat(document.getElementById("serviceFormPrice").value);
        const oldPrice = parseFloat(document.getElementById("serviceFormOldPrice").value) || null;
        const deliveryTime = document.getElementById("serviceFormDelivery").value.trim();
        const image = document.getElementById("serviceFormImage").value.trim();
        const inputLabel = document.getElementById("serviceFormInputLabel").value.trim();

        const categoryObj = CATEGORIES_LIST.find(c => c.id === catId);
        const categoryName = categoryObj ? categoryObj.name : "قسم خدمات العامة";

        if (idVal) {
            const target = SERVICES_DATA.find(s => s.id === parseInt(idVal));
            if (target) {
                target.name = name;
                target.categoryId = catId;
                target.categoryName = categoryName;
                target.badge = badge;
                target.price = price;
                target.oldPrice = oldPrice;
                target.deliveryTime = deliveryTime;
                target.image = image;
                target.inputLabel = inputLabel;
                logAdminMessage(`[تعديل خدمة] تم تعديل الخدمة #${idVal} (${name}) بنجاح.`);
            }
        } else {
            const newId = Math.floor(5000 + Math.random() * 1000);
            const newServiceObj = {
                id: newId,
                categoryId: catId,
                categoryName: categoryName,
                name: name,
                price: price,
                oldPrice: oldPrice,
                image: image,
                badge: badge,
                inputLabel: inputLabel,
                inputPlaceholder: `أدخل ${inputLabel}...`,
                deliveryTime: deliveryTime
            };
            SERVICES_DATA.unshift(newServiceObj);
            logAdminMessage(`[إضافة خدمة جديدة] تم إنشاء خدمة جديدة #${newId} (${name}) في قسم ${categoryName}`);
        }

        saveState();
        serviceFormModal.classList.remove("active");
        renderCategories();
        filterServices();
        renderAdminPortalTables();
        alert(`✅ تم حفظ الخدمة بنجاح وعرضها فوراً في منصة حاجاتي HAGAATY!`);
    };

    window.deleteService = function(serviceId) {
        if (confirm(`هل أنت تأكد من رغبتك في حذف الخدمة #${serviceId} نهائياً؟`)) {
            window.SERVICES_DATA = SERVICES_DATA.filter(s => s.id !== serviceId);
            saveState();
            filterServices();
            renderAdminPortalTables();
            logAdminMessage(`[حذف خدمة] تم حذف الخدمة #${serviceId} نهائياً.`);
            alert("تم حذف الخدمة بنجاح.");
        }
    };

    // ─── دالة تحميل معلومات الدفع للعميل من إعدادات الأدمن ─────────────────
    window.updateDepositInfo = function() {
        const method = document.getElementById("depositMethodSelect")?.value || '';
        const infoBox = document.getElementById("depositPaymentInfo");
        if (!infoBox) return;

        const shamNum  = localStorage.getItem("hagaaty_pay_sham")  || '(لم يُضبط بعد - تواصل مع الإدارة)';
        const usdtAddr = localStorage.getItem("hagaaty_pay_usdt")  || '(لم يُضبط بعد - تواصل مع الإدارة)';
        const paysNum  = localStorage.getItem("hagaaty_pay_paysera") || '(لم يُضبط بعد - تواصل مع الإدارة)';
        const notes    = localStorage.getItem("hagaaty_pay_notes")  || 'تواصل معنا عبر واتساب لأي استفسار.';

        let html = '';
        if (method.includes('شام') || method.includes('Sham')) {
            html = `
                <div style="background:rgba(0,230,118,.08);border:1px solid rgba(0,230,118,.3);border-radius:10px;padding:16px;">
                    <h5 style="color:var(--accent-green);margin-bottom:8px;"><i class="fas fa-money-bill-wave"></i> تحويل عبر الشام كاش</h5>
                    <p style="font-size:14px;margin-bottom:6px;">رقم المحفظة / حساب الاستلام:</p>
                    <code style="background:rgba(255,255,255,.07);padding:8px 14px;border-radius:6px;font-size:16px;display:block;letter-spacing:1px;">${shamNum}</code>
                    <p style="font-size:12px;color:var(--text-secondary);margin-top:10px;">📌 ${notes}</p>
                </div>`;
        } else if (method.includes('USDT') || method.includes('usdt')) {
            html = `
                <div style="background:rgba(255,183,3,.08);border:1px solid rgba(255,183,3,.3);border-radius:10px;padding:16px;">
                    <h5 style="color:var(--accent-gold);margin-bottom:8px;"><i class="fab fa-bitcoin"></i> تحويل عبر USDT (TRC-20)</h5>
                    <p style="font-size:14px;margin-bottom:6px;">عنوان المحفظة (TRC-20):</p>
                    <code style="background:rgba(255,255,255,.07);padding:8px 14px;border-radius:6px;font-size:13px;display:block;word-break:break-all;">${usdtAddr}</code>
                    <p style="font-size:12px;color:var(--text-secondary);margin-top:10px;">⚠️ تأكد أنك تستخدم شبكة TRC-20 فقط. ${notes}</p>
                </div>`;
        } else if (method.includes('Paysera') || method.includes('Visa')) {
            html = `
                <div style="background:rgba(79,172,254,.08);border:1px solid rgba(79,172,254,.3);border-radius:10px;padding:16px;">
                    <h5 style="color:var(--accent-blue);margin-bottom:8px;"><i class="fas fa-credit-card"></i> تحويل عبر Paysera / Visa</h5>
                    <p style="font-size:14px;margin-bottom:6px;">رقم / تفاصيل الحساب:</p>
                    <code style="background:rgba(255,255,255,.07);padding:8px 14px;border-radius:6px;font-size:15px;display:block;">${paysNum}</code>
                    <p style="font-size:12px;color:var(--text-secondary);margin-top:10px;">📌 ${notes}</p>
                </div>`;
        }
        infoBox.innerHTML = html;
    };

    // ─── إرسال طلب الإيداع ────────────────────────────────────────────────────
    window.submitDepositRequest = function() {
        if (!currentUser) {
            alert('🔑 يرجى تسجيل الدخول أولاً لتتمكن من تقديم طلب إيداع.');
            openAuthModal();
            return;
        }

        const method = document.getElementById('depositMethodSelect').value;
        const amount = parseFloat(document.getElementById('depositAmount').value);
        const txId   = document.getElementById('depositTxId').value.trim();

        if (!amount || amount <= 0) { alert('يرجى إدخال مبلغ صحيح (أكبر من صفر)!'); return; }
        if (!txId) { alert('يرجى إدخال رقم الإشعار أو معرف العملية!'); return; }

        const newDeposit = {
            id:          Math.floor(4000 + Math.random() * 10000),
            clientEmail: currentUser.email,
            clientName:  currentUser.name,
            method:      method,
            amount:      amount,
            txId:        txId,
            date:        new Date().toISOString().split('T')[0],
            status:      'قيد المراجعة'
        };

        depositsList.unshift(newDeposit);
        saveState();

        document.getElementById('depositTxId').value = '';
        alert(`✅ تم إرسال طلب الشحن بقيمة $${amount} للإدارة بنجاح!\nسيتم إضافة الرصيد فور التأكد من وصول التحويل.`);
        renderUserPortalTables();
    };

    window.approveDeposit = function(depositId) {
        const dep = depositsList.find(d => d.id === depositId);
        if (dep && dep.status === "قيد المراجعة") {
            dep.status = "مكتمل";
            let targetUser = usersList.find(u => u.email.toLowerCase() === dep.clientEmail.toLowerCase());
            if (targetUser) {
                targetUser.balance += dep.amount;
                if (currentUser && currentUser.email.toLowerCase() === dep.clientEmail.toLowerCase()) {
                    currentUser.balance = targetUser.balance;
                }
            }
            saveState();
            updateHeaderAuthState();
            renderAdminPortalTables();
            renderUserPortalTables();
            logAdminMessage(`[قبول إيداع] تم تزويد رصيد ${dep.clientName} بمبلغ $${dep.amount} (طلب #${depositId})`);
            alert(`✅ تم قبول طلب الإيداع وإضافة $${dep.amount} لحساب العميل بنجاح!`);
        }
    };

    window.rejectDeposit = function(depositId) {
        const dep = depositsList.find(d => d.id === depositId);
        if (dep) {
            dep.status = "مرفوض";
            saveState();
            renderAdminPortalTables();
            renderUserPortalTables();
            logAdminMessage(`[رفض إيداع] تم رفض طلب الإيداع رقم #${depositId} للعميل ${dep.clientName}`);
            alert(`تم رفض طلب الإيداع رقم #${depositId}.`);
        }
    };

    window.submitSupportTicket = function() {
        if (!currentUser) {
            alert("🔑 يرجى تسجيل الدخول لتقديم تذكرة دعم.");
            openAuthModal();
            return;
        }

        const subject = document.getElementById("ticketSubjectInput").value.trim();
        const body = document.getElementById("ticketBodyInput").value.trim();

        if (!subject || !body) {
            alert("يرجى ملء كافة حقول تذكرة الدعم الفني!");
            return;
        }

        const newTicket = {
            id: Math.floor(100 + Math.random() * 900),
            clientEmail: currentUser.email,
            clientName: currentUser.name,
            subject: subject,
            body: body,
            date: new Date().toISOString().split("T")[0],
            status: "قيد الانتظار",
            reply: "جاري مراجعة التذكرة من فني الدعم..."
        };

        ticketsList.unshift(newTicket);
        saveState();

        document.getElementById("ticketSubjectInput").value = "";
        document.getElementById("ticketBodyInput").value = "";
        alert(`✅ تم فتح التذكرة #${newTicket.id} بنجاح! سيتم الرد عليك قريباً.`);
        renderUserPortalTables();
    };

    window.replySupportTicket = function(ticketId) {
        const tkt = ticketsList.find(t => t.id === ticketId);
        if (tkt) {
            const replyMsg = prompt(`اكتب رد الإدارة على التذكرة #${ticketId} (${tkt.subject}):`, tkt.reply || "");
            if (replyMsg) {
                tkt.reply = replyMsg;
                tkt.status = "مُجاب عليها";
                saveState();
                renderAdminPortalTables();
                renderUserPortalTables();
                logAdminMessage(`[رد تذكرة] تم الرد على التذكرة #${ticketId} للعميل ${tkt.clientName}`);
                alert("تم إرسال رد الإدارة للعميل بنجاح!");
            }
        }
    };

    window.openEditBalanceModal = function(userId) {
        editingUserId = userId;
        const target = usersList.find(u => u.id === userId);
        if (target) {
            document.getElementById("editBalanceUserName").textContent = `تعديل رصيد العميل: ${target.name} (${target.email})`;
            document.getElementById("newBalanceInput").value = target.balance;
            editBalanceModal.classList.add("active");
        }
    };

    window.confirmUpdateBalance = function() {
        const target = usersList.find(u => u.id === editingUserId);
        const newBal = parseFloat(document.getElementById("newBalanceInput").value);
        if (target && !isNaN(newBal)) {
            target.balance = newBal;
            if (currentUser && currentUser.email.toLowerCase() === target.email.toLowerCase()) {
                currentUser.balance = newBal;
            }
            saveState();
            updateHeaderAuthState();
            editBalanceModal.classList.remove("active");
            renderAdminPortalTables();
            logAdminMessage(`[تحديث رصيد] تم ضبط رصيد ${target.name} إلى $${newBal}`);
            alert(`✅ تم تحديث رصيد ${target.name} إلى $${newBal} بنجاح!`);
        }
    };

    window.updateOrderStatus = function(orderId, newStatus) {
        const target = ordersList.find(o => o.id === orderId);
        if (target) {
            const oldStatus = target.status;
            target.status = newStatus;

            if (newStatus === "ملغى" && oldStatus !== "ملغى") {
                let userObj = usersList.find(u => u.email.toLowerCase() === target.clientEmail.toLowerCase());
                if (userObj) {
                    userObj.balance += target.price;
                    if (currentUser && currentUser.email.toLowerCase() === target.clientEmail.toLowerCase()) {
                        currentUser.balance = userObj.balance;
                    }
                    alert(`ℹ️ تم إلغاء الطلب #${orderId} وإعادة مبلغ $${target.price} إلى محفظة العميل تلقائياً.`);
                }
            }

            saveState();
            updateHeaderAuthState();
            logAdminMessage(`[تحديث طلب] تم تغيير حالة الطلب رقم #${orderId} إلى (${newStatus})`);
            renderAdminPortalTables();
            renderUserPortalTables();
        }
    };

    function renderUserPortalTables() {
        const userRecent = document.getElementById("userRecentOrdersTable");
        const userAll = document.getElementById("userAllOrdersTable");
        const userDeposits = document.getElementById("userDepositsTable");
        const userTickets = document.getElementById("userTicketsTable");

        const myEmail = currentUser ? currentUser.email.toLowerCase() : "";
        const myOrders = ordersList.filter(o => o.clientEmail.toLowerCase() === myEmail);
        const myDeposits = depositsList.filter(d => d.clientEmail.toLowerCase() === myEmail);
        const myTickets = ticketsList.filter(t => t.clientEmail.toLowerCase() === myEmail);

        const userTotalOrdersCount = document.getElementById("userTotalOrdersCount");
        const userCompletedOrdersCount = document.getElementById("userCompletedOrdersCount");
        if (userTotalOrdersCount) userTotalOrdersCount.textContent = `${myOrders.length} طلب`;
        if (userCompletedOrdersCount) userCompletedOrdersCount.textContent = `${myOrders.filter(o=>o.status==='مكتمل').length} طلب`;

        const statusBadge = (st) => {
            if (st === "مكتمل" || st === "مُجاب عليها") return `<span class="badge-status badge-success">${st}</span>`;
            if (st === "قيد المعالجة" || st === "قيد المراجعة" || st === "قيد الانتظار") return `<span class="badge-status badge-pending">${st}</span>`;
            return `<span class="badge-status badge-danger">${st}</span>`;
        };

        if (userRecent) {
            userRecent.innerHTML = myOrders.slice(0, 4).map(o => `
                <tr>
                    <td>#${o.id}</td>
                    <td>${o.serviceName}</td>
                    <td>$${o.price.toFixed(2)}</td>
                    <td>${o.date}</td>
                    <td>${statusBadge(o.status)}</td>
                </tr>
            `).join("");
        }

        if (userAll) {
            userAll.innerHTML = myOrders.map(o => `
                <tr>
                    <td>#${o.id}</td>
                    <td>${o.serviceName}</td>
                    <td>${o.accountData}</td>
                    <td>$${o.price.toFixed(2)}</td>
                    <td>${o.date}</td>
                    <td>${statusBadge(o.status)}</td>
                </tr>
            `).join("");
        }

        if (userDeposits) {
            userDeposits.innerHTML = myDeposits.map(d => `
                <tr>
                    <td>#${d.id}</td>
                    <td>${d.method}</td>
                    <td style="color: var(--accent-green); font-weight: 800;">$${d.amount.toFixed(2)}</td>
                    <td>${d.txId}</td>
                    <td>${d.date}</td>
                    <td>${statusBadge(d.status)}</td>
                </tr>
            `).join("");
        }

        if (userTickets) {
            userTickets.innerHTML = myTickets.map(t => `
                <tr>
                    <td>#${t.id}</td>
                    <td><strong>${t.subject}</strong></td>
                    <td>${t.date}</td>
                    <td>${statusBadge(t.status)}</td>
                    <td style="color: var(--accent-cyan);">${t.reply || 'بانتظار الرد...'}</td>
                </tr>
            `).join("");
        }
    }

    function renderAdminPortalTables() {
        const adminStatsTable = document.getElementById("adminStatsOrdersTable");
        const adminServicesTable = document.getElementById("adminServicesTable");
        const adminDepositsTable = document.getElementById("adminDepositsTable");
        const adminOrdersTable = document.getElementById("adminAllOrdersTable");
        const adminUsersTable = document.getElementById("adminUsersTable");
        const adminTicketsTable = document.getElementById("adminTicketsTable");

        const adminTotalSales = document.getElementById("adminTotalSales");
        const adminTotalOrdersCount = document.getElementById("adminTotalOrdersCount");
        const adminTotalUsersCount = document.getElementById("adminTotalUsersCount");

        const totalSalesSum = ordersList.reduce((acc, curr) => curr.status === 'مكتمل' ? acc + curr.price : acc, 0);
        if (adminTotalSales) adminTotalSales.textContent = `$${totalSalesSum.toFixed(2)}`;
        if (adminTotalOrdersCount) adminTotalOrdersCount.textContent = `${ordersList.length} طلب`;
        if (adminTotalUsersCount) adminTotalUsersCount.textContent = `${usersList.length} مستخدم`;

        const statusBadge = (st) => {
            if (st === "مكتمل" || st === "مُجاب عليها") return `<span class="badge-status badge-success">${st}</span>`;
            if (st === "قيد المعالجة" || st === "قيد المراجعة" || st === "قيد الانتظار") return `<span class="badge-status badge-pending">${st}</span>`;
            return `<span class="badge-status badge-danger">${st}</span>`;
        };

        if (adminStatsTable) {
            adminStatsTable.innerHTML = ordersList.slice(0, 5).map(o => `
                <tr>
                    <td>#${o.id}</td>
                    <td>${o.clientName}</td>
                    <td>${o.serviceName}</td>
                    <td>$${o.price.toFixed(2)}</td>
                    <td>${statusBadge(o.status)}</td>
                    <td>
                        <button class="btn-btn btn-primary" style="padding: 4px 10px; font-size: 11px;" onclick="updateOrderStatus(${o.id}, 'مكتمل')"><i class="fas fa-check"></i> قبول وتأكيد</button>
                        <button class="btn-btn btn-outline" style="padding: 4px 10px; font-size: 11px; color: var(--accent-danger);" onclick="updateOrderStatus(${o.id}, 'ملغى')"><i class="fas fa-times"></i> إلغاء وإرجاع</button>
                    </td>
                </tr>
            `).join("");
        }

        if (adminServicesTable) {
            adminServicesTable.innerHTML = SERVICES_DATA.map(s => `
                <tr>
                    <td>#${s.id}</td>
                    <td><strong>${s.name}</strong></td>
                    <td>${s.categoryName}</td>
                    <td style="color: var(--accent-green); font-weight: 800;">$${parseFloat(s.price).toFixed(2)}</td>
                    <td>${s.deliveryTime}</td>
                    <td>
                        <button class="btn-btn btn-primary" style="padding: 4px 10px; font-size: 11px;" onclick="openEditServiceModal(${s.id})"><i class="fas fa-edit"></i> تعديل</button>
                        <button class="btn-btn btn-outline" style="padding: 4px 10px; font-size: 11px; color: var(--accent-danger);" onclick="deleteService(${s.id})"><i class="fas fa-trash"></i> حذف</button>
                    </td>
                </tr>
            `).join("");
        }

        if (adminDepositsTable) {
            adminDepositsTable.innerHTML = depositsList.map(d => `
                <tr>
                    <td>#${d.id}</td>
                    <td>${d.clientName}</td>
                    <td>${d.clientEmail}</td>
                    <td>${d.method}</td>
                    <td style="color: var(--accent-green); font-weight: 800;">$${d.amount.toFixed(2)}</td>
                    <td><code>${d.txId}</code></td>
                    <td>${statusBadge(d.status)}</td>
                    <td>
                        ${d.status === 'قيد المراجعة' ? `
                            <button class="btn-btn btn-primary" style="padding: 4px 10px; font-size: 11px;" onclick="approveDeposit(${d.id})"><i class="fas fa-check"></i> قبول الإيداع</button>
                            <button class="btn-btn btn-outline" style="padding: 4px 10px; font-size: 11px; color: var(--accent-danger);" onclick="rejectDeposit(${d.id})"><i class="fas fa-times"></i> رفض</button>
                        ` : statusBadge(d.status)}
                    </td>
                </tr>
            `).join("");
        }

        if (adminOrdersTable) {
            adminOrdersTable.innerHTML = ordersList.map(o => `
                <tr>
                    <td>#${o.id}</td>
                    <td>${o.clientName}</td>
                    <td>${o.serviceName}</td>
                    <td>${o.accountData}</td>
                    <td>$${o.price.toFixed(2)}</td>
                    <td>${statusBadge(o.status)}</td>
                    <td>
                        <select onchange="updateOrderStatus(${o.id}, this.value)" style="background: var(--bg-primary); color: #fff; border: 1px solid var(--border-color); padding: 4px 8px; border-radius: 6px; font-size: 11px;">
                            <option value="قيد المعالجة" ${o.status === 'قيد المعالجة' ? 'selected' : ''}>قيد المعالجة</option>
                            <option value="مكتمل" ${o.status === 'مكتمل' ? 'selected' : ''}>مكتمل (مقبول)</option>
                            <option value="ملغى" ${o.status === 'ملغى' ? 'selected' : ''}>ملغى (مرفوض مع إرجاع الرصيد)</option>
                        </select>
                    </td>
                </tr>
            `).join("");
        }

        if (adminUsersTable) {
            adminUsersTable.innerHTML = usersList.map(u => `
                <tr>
                    <td>#${u.id}</td>
                    <td>${u.name}</td>
                    <td>${u.email}</td>
                    <td style="color: var(--accent-green); font-weight: 800;">$${u.balance.toFixed(2)}</td>
                    <td><span class="badge-status badge-success">${u.role}</span></td>
                    <td>
                        <button class="btn-btn btn-primary" style="padding: 4px 10px; font-size: 11px;" onclick="openEditBalanceModal(${u.id})"><i class="fas fa-coins"></i> تعديل الرصيد</button>
                    </td>
                </tr>
            `).join("");
        }

        if (adminTicketsTable) {
            adminTicketsTable.innerHTML = ticketsList.map(t => `
                <tr>
                    <td>#${t.id}</td>
                    <td>${t.clientName} (${t.clientEmail})</td>
                    <td><strong>${t.subject}</strong></td>
                    <td>${t.body}</td>
                    <td>${statusBadge(t.status)}</td>
                    <td>
                        <button class="btn-btn btn-primary" style="padding: 4px 10px; font-size: 11px;" onclick="replySupportTicket(${t.id})"><i class="fas fa-reply"></i> الرد على التذكرة</button>
                    </td>
                </tr>
            `).join("");
        }
    }

    function logAdminMessage(msg) {
        const apiLogConsole = document.getElementById("apiLogConsole");
        if (!apiLogConsole) return;
        const time = new Date().toLocaleTimeString("ar-EG");
        apiLogConsole.innerHTML += `<div>[${time}] ${msg}</div>`;
        apiLogConsole.scrollTop = apiLogConsole.scrollHeight;
    }

    // Load API settings from localStorage on start
    const storedEndpoint = localStorage.getItem("hagaaty_api_endpoint") || "/api/proxy";
    const storedApiKey = localStorage.getItem("hagaaty_api_key") || "354dbcb0ae8576a53928cbb361d07a85bcd3aa305b196f85";
    const storedProfitMargin = localStorage.getItem("hagaaty_api_profit_margin") || "15";

    if (document.getElementById("apiEndpoint")) document.getElementById("apiEndpoint").value = storedEndpoint;
    if (document.getElementById("apiKeyInput")) document.getElementById("apiKeyInput").value = storedApiKey;
    if (document.getElementById("apiProfitMargin")) document.getElementById("apiProfitMargin").value = storedProfitMargin;

    // Load cached services from localStorage if exist
    if (storedServices) {
        try {
            const parsed = JSON.parse(storedServices);
            if (Array.isArray(parsed)) {
                SERVICES_DATA.length = 0;
                parsed.forEach(p => SERVICES_DATA.push(p));
            }
        } catch(e) {
            console.error("Error restoring cached services:", e);
        }
    }

    // Load cached categories from localStorage if exist (built after last sync)
    const storedCategories = localStorage.getItem("hagaaty_categories");
    if (storedCategories) {
        try {
            const parsedCats = JSON.parse(storedCategories);
            if (Array.isArray(parsedCats) && parsedCats.length > 0) {
                CATEGORIES_LIST.length = 0;
                parsedCats.forEach(c => CATEGORIES_LIST.push(c));
            }
        } catch(e) {
            console.error("Error restoring cached categories:", e);
        }
    }

    // ============================================================
    // ✅ جزء مزامنة الـ API المقسم والمنظم
    // ============================================================
    const btnSyncProducts = document.getElementById("btnSyncProducts");
    const btnSyncOrders = document.getElementById("btnSyncOrders");
    const btnSyncBalance = document.getElementById("btnSyncBalance");
    const btnSaveApiConfig = document.getElementById("btnSaveApiConfig");

    // 1. مزامنة الخدمات الرقمية
    async function syncProducts(silent = false) {
        const endpoint = document.getElementById("apiEndpoint").value.trim();
        const apiKey = document.getElementById("apiKeyInput").value.trim();
        const profitMargin = parseFloat(document.getElementById("apiProfitMargin").value) || 15;

        if (!endpoint || !apiKey) {
            if (!silent) alert("⚠️ يرجى التأكد من وضع رابط الـ API ومفتاح الـ API أولاً.");
            return;
        }

        logAdminMessage(`[طلب API] جاري الاتصال لجلب الخدمات عبر البروكسي...`);
        if (btnSyncProducts) {
            btnSyncProducts.disabled = true;
            btnSyncProducts.innerHTML = `<i class="fas fa-spinner fa-spin"></i> جاري المزامنة...`;
        }

        try {
            const response = await fetch(endpoint, {
                method: "POST",
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    endpoint: "client/api/products",
                    token: apiKey,
                    method: "GET"
                })
            });

            if (response.ok) {
                const data = await response.json();
                const productsArray = data.products || data || [];

                if (Array.isArray(productsArray) && productsArray.length > 0) {
                    logAdminMessage(`✔ تم استقبال ${productsArray.length} خدمة من المزود. جاري المعالجة الذكية...`);

                    // ================================================================
                    // 🗺️ SMART FRONTEND MAPPER - محرك التحويل الذكي
                    // ================================================================

                    // --- 1. خريطة الصور الديناميكية بناءً على الكلمات المفتاحية ---
                    const IMAGE_MAP = [
                        { keys: ['pubg','ببجي','بابجي','uc','player unknown'],
                          img: 'https://images.unsplash.com/photo-1542751371-adc38448a05e?w=600&auto=format&fit=crop&q=70' },
                        { keys: ['free fire','فري فاير','garena','ff'],
                          img: 'https://images.unsplash.com/photo-1538481199705-c710c4e965fc?w=600&auto=format&fit=crop&q=70' },
                        { keys: ['fortnite','فورتنايت'],
                          img: 'https://images.unsplash.com/photo-1593305841991-05c297ba4575?w=600&auto=format&fit=crop&q=70' },
                        { keys: ['roblox','روبلوكس','robux'],
                          img: 'https://images.unsplash.com/photo-1550745165-9bc0b252726f?w=600&auto=format&fit=crop&q=70' },
                        { keys: ['mobile legends','موبايل ليجندز','ml','mlbb'],
                          img: 'https://images.unsplash.com/photo-1511512578047-dfb367046420?w=600&auto=format&fit=crop&q=70' },
                        { keys: ['tiktok','تيك توك','tikto'],
                          img: 'https://images.unsplash.com/photo-1611162617213-7d7a39e9b1d7?w=600&auto=format&fit=crop&q=70' },
                        { keys: ['youtube','يوتيوب','yt premium'],
                          img: 'https://images.unsplash.com/photo-1611162616305-c69b3fa7fbe0?w=600&auto=format&fit=crop&q=70' },
                        { keys: ['netflix','نتفليكس'],
                          img: 'https://images.unsplash.com/photo-1574375927938-d5a98e8ffe85?w=600&auto=format&fit=crop&q=70' },
                        { keys: ['spotify','سبوتيفاي'],
                          img: 'https://images.unsplash.com/photo-1614680376573-df3480f0c6ff?w=600&auto=format&fit=crop&q=70' },
                        { keys: ['apple','أبل','itunes','app store'],
                          img: 'https://images.unsplash.com/photo-1512499617640-c74ae3a79d37?w=600&auto=format&fit=crop&q=70' },
                        { keys: ['google play','جوجل بلاي','google'],
                          img: 'https://images.unsplash.com/photo-1607252650355-f7fd0460ccdb?w=600&auto=format&fit=crop&q=70' },
                        { keys: ['amazon','أمازون','prime'],
                          img: 'https://images.unsplash.com/photo-1523474253046-8cd2748b5fd2?w=600&auto=format&fit=crop&q=70' },
                        { keys: ['paypal','بايبال'],
                          img: 'https://images.unsplash.com/photo-1563013544-824ae1b704d3?w=600&auto=format&fit=crop&q=70' },
                        { keys: ['شام','shamna','sham cash','شامنا'],
                          img: 'https://images.unsplash.com/photo-1559526324-4b87b5e36e44?w=600&auto=format&fit=crop&q=70' },
                        { keys: ['سيم','sim','رقم وهمي','تفعيل','number','activation','otp','verify'],
                          img: 'https://images.unsplash.com/photo-1601972599720-36938d4ecd31?w=600&auto=format&fit=crop&q=70' },
                        { keys: ['likee','لايكي'],
                          img: 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=600&auto=format&fit=crop&q=70' },
                        { keys: ['instagram','انستقرام','انستغرام'],
                          img: 'https://images.unsplash.com/photo-1611262588024-d12430b98920?w=600&auto=format&fit=crop&q=70' },
                        { keys: ['facebook','فيسبوك','fb'],
                          img: 'https://images.unsplash.com/photo-1563986768494-4dee2763ff3f?w=600&auto=format&fit=crop&q=70' },
                        { keys: ['clash','كلاش'],
                          img: 'https://images.unsplash.com/photo-1493711662062-fa541adb3fc8?w=600&auto=format&fit=crop&q=70' },
                        { keys: ['lol','league','ليج'],
                          img: 'https://images.unsplash.com/photo-1560169897-fc0cdbdfa4d5?w=600&auto=format&fit=crop&q=70' },
                        { keys: ['playstation','سوني','ps4','ps5','psn'],
                          img: 'https://images.unsplash.com/photo-1606144042614-b2417e99c4e3?w=600&auto=format&fit=crop&q=70' },
                        { keys: ['xbox','إكسبوكس'],
                          img: 'https://images.unsplash.com/photo-1621259182978-fbf93132d53d?w=600&auto=format&fit=crop&q=70' },
                        { keys: ['steam','ستيم'],
                          img: 'https://images.unsplash.com/photo-1625805600651-f7caca65b79d?w=600&auto=format&fit=crop&q=70' },
                        { keys: ['telegram','تيليجرام','تلغرام'],
                          img: 'https://images.unsplash.com/photo-1614680376408-81e91ffe3db7?w=600&auto=format&fit=crop&q=70' },
                        { keys: ['اشتراك','subscription','premium'],
                          img: 'https://images.unsplash.com/photo-1558655146-d09347e92766?w=600&auto=format&fit=crop&q=70' },
                        { keys: ['credit','بطاقة','card','gift','هدية'],
                          img: 'https://images.unsplash.com/photo-1559526324-4b87b5e36e44?w=600&auto=format&fit=crop&q=70' },
                    ];
                    const DEFAULT_IMG = 'https://images.unsplash.com/photo-1614064641938-3bbee52942c7?w=600&auto=format&fit=crop&q=70';

                    function getSmartImage(name, categoryName, categoryImg) {
                        if (categoryImg && categoryImg.trim()) {
                            return `https://api.alragheb-store.com/${categoryImg}`;
                        }
                        const lowerName = (name + ' ' + categoryName).toLowerCase();
                        for (const entry of IMAGE_MAP) {
                            if (entry.keys.some(k => lowerName.includes(k))) return entry.img;
                        }
                        return DEFAULT_IMG;
                    }

                    // --- 2. خريطة الشارات (Badges) الذكية ---
                    function getSmartBadge(name, price, index) {
                        const lowerName = name.toLowerCase();
                        if (lowerName.includes('premium') || lowerName.includes('vip')) return '⭐ VIP';
                        if (price < 1) return '💰 الأرخص';
                        if (lowerName.includes('شهر') || lowerName.includes('month')) return '📅 شهري';
                        if (lowerName.includes('سنة') || lowerName.includes('year') || lowerName.includes('annual')) return '📆 سنوي';
                        if (lowerName.includes('ببجي') || lowerName.includes('pubg')) return '🎮 تسليم فوري';
                        if (lowerName.includes('free fire') || lowerName.includes('فري فاير')) return '🔥 حصري';
                        if (index < 5) return '⚡ الأكثر طلباً';
                        if (index % 7 === 0) return '🏷️ عرض خاص';
                        if (index % 11 === 0) return '✅ شحن رسمي';
                        return '🚀 تسليم تلقائي';
                    }

                    // --- 3. خريطة تحديد القسم من الاسم أو category_name ---
                    const CATEGORY_KEYWORD_MAP = [
                        { keys: ['pubg','ببجي','free fire','فري فاير','roblox','روبلوكس','mobile legends','موبايل ليجندز','clash','كلاش','fortnite','lol','league','ليج','playstation','psn','xbox','steam','بلايستيشن','ستيم'],
                          id: 2, name: 'شحن الألعاب', icon: 'fa-gamepad' },
                        { keys: ['tiktok','تيك توك','likee','لايكي','bigo','youtube premium','telegram','تيليجرام','instagram','انستقرام','facebook','فيسبوك','snapchat','سناب','twitter','تويتر'],
                          id: 1, name: 'شحن التطبيقات', icon: 'fa-mobile-alt' },
                        { keys: ['netflix','نتفليكس','spotify','سبوتيفاي','disney','شاهد','وياك','weyyak','anghami','أنغامي','shahid','prime video','crunchyroll'],
                          id: 7, name: 'اشتراكات المشاهدة', icon: 'fa-tv' },
                        { keys: ['رقم وهمي','تفعيل','otp','sms','verify','sim','سيم','activation','number'],
                          id: 19, name: 'تفعيل الأرقام', icon: 'fa-sms' },
                        { keys: ['شام','shamna','sham','حوالة','syriatel','سيريتل','mtn','اتصالات','شحن خط','رصيد خط'],
                          id: 20, name: 'الشام كاش والحوالات', icon: 'fa-money-bill-wave' },
                        { keys: ['paypal','بايبال','paysera','بايسيرا','payoneer','wise','skrill','credit card','بطاقة بنكية'],
                          id: 4, name: 'الدفع الإلكتروني', icon: 'fa-credit-card' },
                        { keys: ['apple','أبل','itunes','google play','جوجل بلاي','amazon','أمازون','steam wallet','gift card','بطاقة هدية','قوقل','ايتونز','ابل'],
                          id: 5, name: 'المتاجر الرقمية', icon: 'fa-store' },
                        { keys: ['متابعين','followers','لايكات','likes','views','مشاهدات','اشتراكات','subscribers','سوشل','social'],
                          id: 37, name: 'السوشل ميديا', icon: 'fa-share-alt' },
                    ];

                    function getSmartCategory(name, categoryName, parentId) {
                        const lowerText = (name + ' ' + categoryName).toLowerCase();
                        for (const cat of CATEGORY_KEYWORD_MAP) {
                            if (cat.keys.some(k => lowerText.includes(k))) {
                                return { id: cat.id, name: cat.name, icon: cat.icon };
                            }
                        }
                        return { id: parentId || 99, name: categoryName || 'خدمات متنوعة', icon: 'fa-bolt' };
                    }
                    
                    // --- 4. خريطة الأقسام الفرعية (Subcategories) ---
                    const SUBCATEGORY_MAP = [
                        { keys: ['pubg', 'ببجي', 'بابجي', 'uc'], name: 'ببجي موبايل - PUBG Mobile' },
                        { keys: ['free fire', 'فري فاير', 'garena'], name: 'فري فاير - Free Fire' },
                        { keys: ['roblox', 'روبلوكس', 'robux'], name: 'روبلوكس - Roblox' },
                        { keys: ['mobile legends', 'موبايل ليجندز', 'mlbb'], name: 'موبايل ليجندز - Mobile Legends' },
                        { keys: ['clash', 'كلاش'], name: 'كلاش أوف كلانس/رويال - Clash' },
                        { keys: ['fortnite', 'فورتنايت'], name: 'فورتنايت - Fortnite' },
                        { keys: ['lol', 'league', 'ليج'], name: 'ليج أوف ليجندز - LOL' },
                        { keys: ['tiktok', 'تيك توك', 'tikto'], name: 'تيك توك - TikTok' },
                        { keys: ['likee', 'لايكي'], name: 'لايكي - Likee' },
                        { keys: ['netflix', 'نتفليكس'], name: 'نتفليكس - Netflix' },
                        { keys: ['spotify', 'سبوتيفاي'], name: 'سبوتيفاي - Spotify' },
                        { keys: ['youtube', 'يوتيوب'], name: 'يوتيوب - YouTube' },
                        { keys: ['telegram', 'تيليجرام', 'تلغرام'], name: 'تيليجرام - Telegram' },
                        { keys: ['instagram', 'انستقرام', 'انستغرام'], name: 'إنستقرام - Instagram' },
                        { keys: ['facebook', 'فيسبوك', 'fb'], name: 'فيسبوك - Facebook' },
                        { keys: ['شام', 'shamna', 'sham cash'], name: 'الشام كاش - ShamCash' },
                        { keys: ['paypal', 'بايبال'], name: 'باي بال - PayPal' },
                        { keys: ['playstation', 'سوني', 'ps4', 'ps5', 'psn'], name: 'بلايستيشن - PlayStation' },
                        { keys: ['xbox', 'إكسبوكس'], name: 'إكسبوكس - Xbox' },
                        { keys: ['steam', 'ستيم'], name: 'ستيم - Steam' },
                        { keys: ['apple', 'أبل', 'itunes'], name: 'أبل - Apple/iTunes' },
                        { keys: ['google', 'جوجل بلاي'], name: 'جوجل بلاي - Google Play' },
                        { keys: ['amazon', 'أمازون'], name: 'أمازون - Amazon' },
                        { keys: ['سيم', 'sim', 'رقم وهمي', 'تفعيل', 'number', 'activation', 'otp', 'verify'], name: 'تفعيل أرقام - Virtual Numbers' }
                    ];

                    function getSubCategory(name, categoryName) {
                        const lowerText = (name + ' ' + categoryName).toLowerCase();
                        for (const sub of SUBCATEGORY_MAP) {
                            if (sub.keys.some(k => lowerText.includes(k))) {
                                return sub.name;
                            }
                        }
                        return categoryName || 'خدمات متنوعة';
                    }

                    // --- 5. استخراج نوع الشحن (Shipping Type) والمنتج النهائي ---
                    function getShippingTypeAndProduct(name) {
                        // نحاول فصل الاسم باستخدام "-" أو "–"
                        const parts = name.split(/-|–/);
                        if (parts.length > 1) {
                            const type = parts[0].trim();
                            const prod = parts.slice(1).join(' - ').trim();
                            return { type: type, product: prod };
                        }
                        
                        // إذا لم نجد الشريطة، نحاول البحث عن أول رقم في الكلمة لفصلها
                        const match = name.match(/^(.*?)\s*(\d+.*)$/);
                        if (match) {
                            return { type: match[1].trim(), product: match[2].trim() };
                        }

                        // في أسوأ الأحوال
                        return { type: 'شحن مباشر - Direct', product: name };
                    }

                    // --- 6. تنفيذ عملية التحويل الكاملة ---
                    const newServices = productsArray.map((item, index) => {
                        const rawName = item.name || 'خدمة غير معروفة';
                        const rawCategoryName = item.category_name || '';
                        const parentId = item.parent_id || 0;

                        const smartCat = getSmartCategory(rawName, rawCategoryName, parentId);
                        const subCat = getSubCategory(rawName, rawCategoryName);
                        const typeInfo = getShippingTypeAndProduct(rawName);

                        const rawPrice = parseFloat(item.price || item.base_price || 0);
                        const finalPrice = parseFloat((rawPrice * (1 + profitMargin / 100)).toFixed(2));
                        const basePrice = item.base_price ? parseFloat((parseFloat(item.base_price) * 1.15).toFixed(2)) : null;

                        return {
                            id: item.id || (5000 + index),
                            categoryId: smartCat.id,
                            categoryName: smartCat.name,
                            subCategory: subCat,
                            shippingType: typeInfo.type,
                            productName: typeInfo.product,
                            name: rawName,
                            price: finalPrice,
                            oldPrice: basePrice && basePrice > finalPrice ? basePrice : null,
                            image: getSmartImage(rawName, rawCategoryName, item.category_img || ''),
                            badge: getSmartBadge(rawName, finalPrice, index),
                            inputLabel: (item.params && item.params[0]) ? item.params[0] : 'معرّف الحساب / Player ID',
                            inputPlaceholder: `أدخل ${(item.params && item.params[0]) ? item.params[0] : 'المعرّف هنا'}...`,
                            deliveryTime: 'فوري تلقائي',
                            available: item.available !== false,
                            productType: item.product_type || 'package',
                            qtyValues: item.qty_values || null
                        };
                    });

                    // --- 7. بناء CATEGORIES_LIST ديناميكياً من الخدمات الفعلية ---tnite' },
                        { keys: ['lol', 'league', 'ليج'], name: 'ليج أوف ليجندز - LOL' },
                        { keys: ['tiktok', 'تيك توك', 'tikto'], name: 'تيك توك - TikTok' },
                        { keys: ['likee', 'لايكي'], name: 'لايكي - Likee' },
                        { keys: ['netflix', 'نتفليكس'], name: 'نتفليكس - Netflix' },
                        { keys: ['spotify', 'سبوتيفاي'], name: 'سبوتيفاي - Spotify' },
                        { keys: ['youtube', 'يوتيوب'], name: 'يوتيوب - YouTube' },
                        { keys: ['telegram', 'تيليجرام', 'تلغرام'], name: 'تيليجرام - Telegram' },
                        { keys: ['instagram', 'انستقرام', 'انستغرام'], name: 'إنستقرام - Instagram' },
                        { keys: ['facebook', 'فيسبوك', 'fb'], name: 'فيسبوك - Facebook' },
                        { keys: ['شام', 'shamna', 'sham cash'], name: 'الشام كاش - ShamCash' },
                        { keys: ['paypal', 'بايبال'], name: 'باي بال - PayPal' },
                        { keys: ['playstation', 'سوني', 'ps4', 'ps5', 'psn'], name: 'بلايستيشن - PlayStation' },
                        { keys: ['xbox', 'إكسبوكس'], name: 'إكسبوكس - Xbox' },
                        { keys: ['steam', 'ستيم'], name: 'ستيم - Steam' },
                        { keys: ['apple', 'أبل', 'itunes'], name: 'أبل - Apple/iTunes' },
                        { keys: ['google', 'جوجل بلاي'], name: 'جوجل بلاي - Google Play' },
                        { keys: ['amazon', 'أمازون'], name: 'أمازون - Amazon' },
                        { keys: ['سيم', 'sim', 'رقم وهمي', 'تفعيل', 'number', 'activation', 'otp', 'verify'], name: 'تفعيل أرقام - Virtual Numbers' }
                    ];


                    // --- 5. بناء CATEGORIES_LIST ديناميكياً من الخدمات الفعلية ---
                    const usedCatIds = new Set(newServices.map(s => s.categoryId));
                    const usedCatNames = {};
                    newServices.forEach(s => {
                        if (!usedCatNames[s.categoryId]) {
                            usedCatNames[s.categoryId] = { name: s.categoryName };
                        }
                    });

                    // دمج الأقسام من الخريطة الثابتة مع المكتشفة ديناميكياً
                    const builtCategories = [{ id: 0, name: 'الكل', icon: 'fa-th-large', count: newServices.length }];
                    CATEGORY_KEYWORD_MAP.forEach(cat => {
                        if (usedCatIds.has(cat.id)) {
                            const count = newServices.filter(s => s.categoryId === cat.id).length;
                            builtCategories.push({ id: cat.id, name: cat.name, icon: cat.icon, count });
                        }
                    });
                    // أي قسم ديناميكي غير موجود في الخريطة
                    usedCatIds.forEach(catId => {
                        if (!builtCategories.find(c => c.id === catId)) {
                            const count = newServices.filter(s => s.categoryId === catId).length;
                            builtCategories.push({ id: catId, name: usedCatNames[catId].name, icon: 'fa-bolt', count });
                        }
                    });

                    // تحديث مصفوفة CATEGORIES_LIST في مكانها بشكل ديناميكي
                    CATEGORIES_LIST.length = 0;
                    builtCategories.forEach(c => CATEGORIES_LIST.push(c));

                    // --- 6. حفظ وعرض النتائج ---
                    SERVICES_DATA.length = 0;
                    newServices.forEach(srv => SERVICES_DATA.push(srv));
                    localStorage.setItem("hagaaty_services", JSON.stringify(SERVICES_DATA));
                    localStorage.setItem("hagaaty_categories", JSON.stringify(CATEGORIES_LIST));

                    logAdminMessage(`✔ تم بناء ${CATEGORIES_LIST.length - 1} قسم ديناميكي وتطبيق نسبة الربح (+${profitMargin}%) بنجاح.`);
                    logAdminMessage(`✔ تم تحديث ${newServices.length} خدمة مع صور وشارات وأقسام ذكية.`);

                    // إعادة الرسم المباشر دون الحاجة لإعادة تحميل الصفحة
                    renderCategories();
                    filterServices();

                    if (!silent) alert(`✅ تم مزامنة ${newServices.length} خدمة في ${CATEGORIES_LIST.length - 1} قسم بنجاح!`);
                } else {
                    logAdminMessage(`[تحذير] لم يرجع المزود أي خدمات أو الرد فارغ.`);
                }
            } else {
                logAdminMessage(`[خطأ] فشل جلب الخدمات. كود الاستجابة: ${response.status}`);
            }
        } catch (err) {
            logAdminMessage(`[خطأ API] تعذر المزامنة: ${err.message}`);
        } finally {
            if (btnSyncProducts) {
                btnSyncProducts.disabled = false;
                btnSyncProducts.innerHTML = `<i class="fas fa-cubes"></i> مزامنة الخدمات`;
            }
        }
    }

    // 2. مزامنة وتحديث حالة الطلبات قيد المعالجة
    async function syncOrders() {
        const endpoint = document.getElementById("apiEndpoint").value.trim();
        const apiKey = document.getElementById("apiKeyInput").value.trim();

        if (!endpoint || !apiKey) {
            alert("⚠️ يرجى ضبط الإعدادات وحفظها أولاً.");
            return;
        }

        const pendingOrders = ordersList.filter(o => o.status === "قيد المعالجة" || o.status === "wait" || o.status === "Pending");
        if (pendingOrders.length === 0) {
            alert("ℹ️ لا توجد أي طلبات معلقة (قيد المعالجة) حالياً لتحديثها.");
            return;
        }

        logAdminMessage(`[تحديث الطلبات] جاري فحص حالة ${pendingOrders.length} طلب معلق...`);
        if (btnSyncOrders) {
            btnSyncOrders.disabled = true;
            btnSyncOrders.innerHTML = `<i class="fas fa-spinner fa-spin"></i> جاري الفحص...`;
        }

        try {
            // نأخذ معرفات الطلبات عند المزود
            const providerIds = pendingOrders.map(o => o.providerOrderId || o.id);
            const targetUrl = `client/api/check?orders=[${providerIds.join(',')}]`;

            const response = await fetch(endpoint, {
                method: "POST",
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    endpoint: targetUrl,
                    token: apiKey,
                    method: "GET"
                })
            });

            if (response.ok) {
                const resData = await response.json();
                if (resData && resData.status === 'OK' && Array.isArray(resData.data)) {
                    let updatedCount = 0;
                    resData.data.forEach(srvOrder => {
                        const localOrder = ordersList.find(o => o.providerOrderId === srvOrder.order_id || o.id.toString() === srvOrder.order_id);
                        if (localOrder && srvOrder.status) {
                            const newStatus = srvOrder.status === 'accept' ? 'مكتمل' : srvOrder.status === 'reject' ? 'ملغى' : 'قيد المعالجة';
                            if (localOrder.status !== newStatus) {
                                updateOrderStatus(localOrder.id, newStatus);
                                updatedCount++;
                            }
                        }
                    });
                    logAdminMessage(`✔ تم تحديث حالة ${updatedCount} طلب من السيرفر بنجاح.`);
                    alert(`✅ تم التحقق وتحديث حالة ${updatedCount} طلب بنجاح!`);
                } else {
                    logAdminMessage(`[تحذير] استجابة فحص الطلبات فارغة أو غير متوقعة.`);
                }
            } else {
                logAdminMessage(`[خطأ] فشل التحقق من الطلبات. كود الاستجابة: ${response.status}`);
            }
        } catch (err) {
            logAdminMessage(`[خطأ] فشل أثناء فحص الطلبات: ${err.message}`);
        } finally {
            if (btnSyncOrders) {
                btnSyncOrders.disabled = false;
                btnSyncOrders.innerHTML = `<i class="fas fa-receipt"></i> مزامنة الطلبات`;
            }
        }
    }

    // 3. مزامنة رصيد حساب الأدمن من المزود الرئيسي
    async function syncBalance() {
        const endpoint = document.getElementById("apiEndpoint").value.trim();
        const apiKey = document.getElementById("apiKeyInput").value.trim();

        if (!endpoint || !apiKey) {
            alert("⚠️ يرجى ضبط الإعدادات وحفظها أولاً.");
            return;
        }

        logAdminMessage(`[الرصيد] جاري الاتصال لمعرفة رصيدك المتبقي...`);
        if (btnSyncBalance) {
            btnSyncBalance.disabled = true;
            btnSyncBalance.innerHTML = `<i class="fas fa-spinner fa-spin"></i> جاري الجلب...`;
        }

        try {
            const response = await fetch(endpoint, {
                method: "POST",
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    endpoint: "client/api/profile",
                    token: apiKey,
                    method: "GET"
                })
            });

            if (response.ok) {
                const data = await response.json();
                if (data && data.balance) {
                    logAdminMessage(`✔ رصيدك الحالي عند المزود هو: $${data.balance} (حساب: ${data.email})`);
                    
                    // شحن رصيد الأدمن العام في المتجر المحلي ليعكس القيمة الحقيقية
                    const adminUser = usersList.find(u => u.email === "admin@gmail.com");
                    if (adminUser) {
                        adminUser.balance = parseFloat(data.balance);
                        saveState();
                        updateHeaderAuthState();
                        renderAdminPortalTables();
                    }
                    
                    alert(`💰 تم مزامنة الرصيد بنجاح!\nالرصيد الحالي: $${data.balance}\nالحساب: ${data.email}`);
                } else {
                    logAdminMessage(`[تحذير] رد غير معروف من الملف الشخصي.`);
                }
            } else {
                logAdminMessage(`[خطأ] فشل جلب الرصيد. كود الاستجابة: ${response.status}`);
            }
        } catch (err) {
            logAdminMessage(`[خطأ] فشل جلب الرصيد: ${err.message}`);
        } finally {
            if (btnSyncBalance) {
                btnSyncBalance.disabled = false;
                btnSyncBalance.innerHTML = `<i class="fas fa-wallet"></i> مزامنة الرصيد`;
            }
        }
    }

    if (btnSyncProducts) btnSyncProducts.addEventListener("click", () => syncProducts(false));
    if (btnSyncOrders) btnSyncOrders.addEventListener("click", syncOrders);
    if (btnSyncBalance) btnSyncBalance.addEventListener("click", syncBalance);

    if (btnSaveApiConfig) {
        btnSaveApiConfig.addEventListener("click", async () => {
            const endpoint = document.getElementById("apiEndpoint").value.trim();
            const apiKey = document.getElementById("apiKeyInput").value.trim();
            const profitMargin = document.getElementById("apiProfitMargin").value.trim();

            localStorage.setItem("hagaaty_api_endpoint", endpoint);
            localStorage.setItem("hagaaty_api_key", apiKey);
            localStorage.setItem("hagaaty_api_profit_margin", profitMargin);

            logAdminMessage(`[حفظ الإعدادات] تم التعديل والحفظ بنجاح.`);
            
            // مزامنة تلقائية وسريعة للخدمات عند الحفظ مباشرة
            await syncProducts(true);
            
            alert("✅ تم حفظ إعدادات الـ API والمزامنة التلقائية للخدمات بنجاح!");
        });
    }

    // Search Listener
    if (searchInput) searchInput.addEventListener("input", filterServices);

    // Init App
    goToLevel(1); // يبدأ من المستوى الأول دائماً
    updateHeaderAuthState();
    loadPaymentSettings();    // تحميل أرقام التحويل المحفوظة في لوحة الأدمن
    updateDepositInfo();      // تحديث صندوق معلومات الدفع للعميل فوراً
    logAdminMessage("نظام منصة حاجاتي HAGAATY DIGITAL الحي جاهز ومفعل بالكامل للإطلاق.");
});