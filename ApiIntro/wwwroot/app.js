const API_BASE = '/api';

let deptState = { pageNumber: 1, totalPages: 1 };
let empState = { pageNumber: 1, totalPages: 1 };

// ==================== INIT ====================
document.addEventListener('DOMContentLoaded', () => {
    renderRegisteredUsers();
    const token = localStorage.getItem('jwt_token');
    const email = localStorage.getItem('user_email');

    if (token) {
        showDashboard(email);
    } else {
        showAuth();
    }
});

function getAuthHeaders(isJson = true) {
    const token = localStorage.getItem('jwt_token');
    const headers = {
        'Authorization': `Bearer ${token}`
    };
    if (isJson) {
        headers['Content-Type'] = 'application/json';
    }
    return headers;
}

async function parseErrorMessage(res) {
    try {
        const text = await res.text();
        if (!text) return `Xəta kodu: ${res.status}`;
        const json = JSON.parse(text);
        if (json.errors) {
            if (Array.isArray(json.errors)) return json.errors.join(', ');
            return Object.values(json.errors).flat().join(', ');
        }
        return json.message || json.title || text;
    } catch {
        return `Xəta kodu: ${res.status}`;
    }
}

// ==================== REGISTERED USERS TRACKER ====================
function saveRegisteredUser(fullName, email) {
    const list = JSON.parse(localStorage.getItem('registered_users') || '[]');
    const exists = list.find(u => u.email.toLowerCase() === email.toLowerCase());
    if (!exists) {
        list.unshift({ fullName: fullName || email, email });
        localStorage.setItem('registered_users', JSON.stringify(list));
    }
    renderRegisteredUsers();
}

function renderRegisteredUsers() {
    const list = JSON.parse(localStorage.getItem('registered_users') || '[]');
    const box = document.getElementById('registered-users-box');
    const container = document.getElementById('registered-users-list');
    if (!box || !container) return;

    if (list.length === 0) {
        box.classList.add('hidden');
        return;
    }

    box.classList.remove('hidden');
    container.innerHTML = list.map(u => `
        <div class="reg-user-chip" onclick="fillLoginEmail('${escapeHtml(u.email)}')">
            <span><strong>${escapeHtml(u.fullName)}</strong></span>
            <span class="td-muted">${escapeHtml(u.email)}</span>
        </div>
    `).join('');
}

function fillLoginEmail(email) {
    switchAuthTab('login');
    document.getElementById('login-email').value = email;
    document.getElementById('login-password').focus();
}

// ==================== AUTH FLOW ====================
function switchAuthTab(tab) {
    document.getElementById('auth-error').classList.add('hidden');
    document.getElementById('auth-success').classList.add('hidden');

    if (tab === 'login') {
        document.getElementById('tab-login').classList.add('active');
        document.getElementById('tab-register').classList.remove('active');
        document.getElementById('login-form').classList.remove('hidden');
        document.getElementById('register-form').classList.add('hidden');
    } else {
        document.getElementById('tab-register').classList.add('active');
        document.getElementById('tab-login').classList.remove('active');
        document.getElementById('register-form').classList.remove('hidden');
        document.getElementById('login-form').classList.add('hidden');
    }
}

async function handleLogin(e) {
    e.preventDefault();
    const email = document.getElementById('login-email').value.trim();
    const password = document.getElementById('login-password').value;
    const errBox = document.getElementById('auth-error');
    errBox.classList.add('hidden');

    try {
        const res = await fetch(`${API_BASE}/Auth/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email, password })
        });

        if (!res.ok) throw new Error(await parseErrorMessage(res));

        const data = await res.json();
        const token = data.token || data.accessToken || data.jwtToken;
        if (!token) throw new Error('Server token qaytarmadı.');

        localStorage.setItem('jwt_token', token);
        localStorage.setItem('user_email', data.email || email);
        saveRegisteredUser(data.fullName || email, data.email || email);
        showDashboard(data.email || email);
    } catch (err) {
        errBox.textContent = err.message;
        errBox.classList.remove('hidden');
    }
}

async function handleRegister(e) {
    e.preventDefault();
    const fullName = document.getElementById('reg-fullname').value.trim();
    const email = document.getElementById('reg-email').value.trim();
    const password = document.getElementById('reg-password').value;
    const errBox = document.getElementById('auth-error');
    const okBox = document.getElementById('auth-success');
    errBox.classList.add('hidden');
    okBox.classList.add('hidden');

    try {
        const res = await fetch(`${API_BASE}/Auth/register`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ fullName, email, password })
        });

        if (!res.ok) throw new Error(await parseErrorMessage(res));

        saveRegisteredUser(fullName, email);
        switchAuthTab('login');
        document.getElementById('login-email').value = email;
        okBox.textContent = 'Qeydiyyat uğurla tamamlandı! İndi daxil ola bilərsiniz.';
        okBox.classList.remove('hidden');
    } catch (err) {
        errBox.textContent = err.message;
        errBox.classList.remove('hidden');
    }
}

function logout() {
    localStorage.removeItem('jwt_token');
    localStorage.removeItem('user_email');
    showAuth();
}

function showAuth() {
    renderRegisteredUsers();
    document.getElementById('dashboard-screen').classList.add('hidden');
    document.getElementById('auth-screen').classList.remove('hidden');
}

function showDashboard(email) {
    document.getElementById('auth-screen').classList.add('hidden');
    document.getElementById('dashboard-screen').classList.remove('hidden');
    document.getElementById('user-email-display').textContent = email || '';
    switchSection('departments');
}

// ==================== NAVIGATION ====================
function switchSection(section) {
    ['departments', 'employees', 'products'].forEach(s => {
        document.getElementById(`nav-${s}`).classList.toggle('active', s === section);
        document.getElementById(`section-${s}`).classList.toggle('hidden', s !== section);
    });

    if (section === 'departments') loadDepartments(1);
    else if (section === 'employees') loadEmployees(1);
    else if (section === 'products') loadProducts();
}

// ==================== DEPARTMENTS CRUD ([FromForm]) ====================
async function seedDefaultDepartments() {
    const defaults = [
        { name: 'IT Şöbəsi', location: '28 may', description: 'Proqram təminatı və texniki dəstək' },
        { name: 'Satış Şöbəsi', location: 'Nizami küçəsi', description: 'Müştərilərlə iş və satış' },
        { name: 'Marketinq', location: 'Gənclik', description: 'Reklam və brendinq' }
    ];

    for (const item of defaults) {
        const fd = new FormData();
        fd.append('Name', item.name);
        fd.append('Location', item.location);
        fd.append('Description', item.description);

        await fetch(`${API_BASE}/Departments`, {
            method: 'POST',
            headers: getAuthHeaders(false),
            body: fd
        });
    }
    loadDepartments(1);
}

async function loadDepartments(page = 1) {
    deptState.pageNumber = page;
    const search = encodeURIComponent(document.getElementById('dept-search').value.trim());
    const pageSize = document.getElementById('dept-pagesize').value;

    const res = await fetch(`${API_BASE}/Departments?search=${search}&pageNumber=${page}&pageSize=${pageSize}`, {
        headers: getAuthHeaders()
    });

    if (res.status === 401) return logout();
    const data = await res.json();

    const items = data.items || [];
    const totalCount = data.totalCount ?? items.length;
    deptState.totalPages = data.totalPages || Math.max(1, Math.ceil(totalCount / pageSize));

    const tbody = document.getElementById('dept-table-body');
    if (items.length === 0) {
        tbody.innerHTML = `<tr><td colspan="4" class="td-muted" style="text-align:center;padding:24px;">Məlumat tapılmadı</td></tr>`;
    } else {
        tbody.innerHTML = items.map(d => `
            <tr>
                <td class="td-bold">${escapeHtml(d.name || '')}</td>
                <td class="td-muted">${escapeHtml(d.location || d.address || '')}</td>
                <td class="td-muted">${escapeHtml(d.description || '')}</td>
                <td>
                    <div class="actions-group">
                        <button class="btn-outline btn-sm" onclick="viewDepartment(${d.id})">Bax</button>
                        <button class="btn-outline btn-sm" onclick="openDeptModal(${d.id})">Redaktə et</button>
                        <button class="btn-outline btn-sm" onclick="openImageModal(${d.id})">Şəkil əlavə et</button>
                        <button class="btn-outline btn-sm" onclick="deleteDepartment(${d.id})">Sil</button>
                    </div>
                </td>
            </tr>
        `).join('');
    }

    document.getElementById('dept-pagination-info').textContent =
        `${deptState.pageNumber} / ${deptState.totalPages} səhifə · ${totalCount} nəticə`;
    document.getElementById('dept-prev-btn').disabled = deptState.pageNumber <= 1;
    document.getElementById('dept-next-btn').disabled = deptState.pageNumber >= deptState.totalPages;
}

function changeDeptPage(delta) {
    const next = deptState.pageNumber + delta;
    if (next >= 1 && next <= deptState.totalPages) loadDepartments(next);
}

async function openDeptModal(id = null) {
    document.getElementById('dept-modal-error').classList.add('hidden');
    document.getElementById('dept-id').value = id || '';
    document.getElementById('dept-modal-title').textContent = id ? 'Şöbəni redaktə et' : 'Yeni şöbə';
    document.getElementById('dept-image-file').value = '';

    if (id) {
        const res = await fetch(`${API_BASE}/Departments/${id}`, { headers: getAuthHeaders() });
        if (res.ok) {
            const d = await res.json();
            document.getElementById('dept-name').value = d.name || '';
            document.getElementById('dept-address').value = d.location || d.address || '';
            document.getElementById('dept-description').value = d.description || '';
        }
    } else {
        document.getElementById('dept-name').value = '';
        document.getElementById('dept-address').value = '';
        document.getElementById('dept-description').value = '';
    }

    document.getElementById('dept-modal').classList.remove('hidden');
}

async function saveDepartment(e) {
    e.preventDefault();
    const errBox = document.getElementById('dept-modal-error');
    errBox.classList.add('hidden');

    const id = document.getElementById('dept-id').value;
    const fd = new FormData();
    fd.append('Name', document.getElementById('dept-name').value.trim());
    fd.append('Location', document.getElementById('dept-address').value.trim());
    fd.append('Description', document.getElementById('dept-description').value.trim());

    const fileInput = document.getElementById('dept-image-file');
    if (fileInput.files.length > 0) {
        fd.append('ImageFile', fileInput.files[0]);
    }

    const url = id ? `${API_BASE}/Departments/${id}` : `${API_BASE}/Departments`;
    const method = id ? 'PUT' : 'POST';

    const res = await fetch(url, {
        method,
        headers: getAuthHeaders(false),
        body: fd
    });

    if (res.ok) {
        closeModal('dept-modal');
        loadDepartments(deptState.pageNumber);
    } else {
        errBox.textContent = await parseErrorMessage(res);
        errBox.classList.remove('hidden');
    }
}

async function viewDepartment(id) {
    const res = await fetch(`${API_BASE}/Departments/${id}`, { headers: getAuthHeaders() });
    if (!res.ok) return;
    const d = await res.json();

    const imgHtml = d.imageUrl ? `<img src="${d.imageUrl}" alt="Department image">` : '';

    document.getElementById('view-modal-title').textContent = d.name || 'Şöbə məlumatı';
    document.getElementById('view-modal-body').innerHTML = `
        <p><strong>Ad:</strong> ${escapeHtml(d.name || '-')}</p>
        <p><strong>Ünvan:</strong> ${escapeHtml(d.location || d.address || '-')}</p>
        <p><strong>Təsvir:</strong> ${escapeHtml(d.description || '-')}</p>
        ${imgHtml}
    `;
    document.getElementById('view-modal').classList.remove('hidden');
}

async function deleteDepartment(id) {
    if (!confirm('Bu şöbəni silmək istədiyinizə əminsiniz?')) return;
    const res = await fetch(`${API_BASE}/Departments/${id}`, {
        method: 'DELETE',
        headers: getAuthHeaders()
    });
    if (res.ok) loadDepartments(deptState.pageNumber);
    else alert(await parseErrorMessage(res));
}

async function uploadDepartmentImage(e) {
    e.preventDefault();
    const errBox = document.getElementById('img-modal-error');
    errBox.classList.add('hidden');

    const id = document.getElementById('img-dept-id').value;
    const fileInput = document.getElementById('img-file-input');
    if (!fileInput.files.length) return;

    const getRes = await fetch(`${API_BASE}/Departments/${id}`, { headers: getAuthHeaders() });
    if (!getRes.ok) {
        errBox.textContent = await parseErrorMessage(getRes);
        errBox.classList.remove('hidden');
        return;
    }
    const dept = await getRes.json();

    const fd = new FormData();
    fd.append('Name', dept.name || '');
    fd.append('Location', dept.location || dept.address || '');
    fd.append('Description', dept.description || '');
    fd.append('ImageFile', fileInput.files[0]);

    const res = await fetch(`${API_BASE}/Departments/${id}`, {
        method: 'PUT',
        headers: getAuthHeaders(false),
        body: fd
    });

    if (res.ok) {
        closeModal('image-modal');
        loadDepartments(deptState.pageNumber);
    } else {
        errBox.textContent = await parseErrorMessage(res);
        errBox.classList.remove('hidden');
    }
}
// Upload Image via PUT /api/Departments/{id} ([FromForm] DepartmentUpdateDto with ImageFile)
function openImageModal(deptId) {
    document.getElementById('img-modal-error').classList.add('hidden');
    document.getElementById('img-dept-id').value = deptId;
    document.getElementById('img-file-input').value = '';
    document.getElementById('image-modal').classList.remove('hidden');
}

async function uploadDepartmentImage(e) {
    e.preventDefault();
    const errBox = document.getElementById('img-modal-error');
    errBox.classList.add('hidden');

    const id = document.getElementById('img-dept-id').value;
    const fileInput = document.getElementById('img-file-input');
    if (!fileInput.files.length) return;

    const getRes = await fetch(`${API_BASE}/Departments/${id}`, { headers: getAuthHeaders() });
    if (!getRes.ok) {
        errBox.textContent = await parseErrorMessage(getRes);
        errBox.classList.remove('hidden');
        return;
    }
    const dept = await getRes.json();

    const fd = new FormData();
    fd.append('Name', dept.name || '');
    fd.append('Address', dept.address || '');
    fd.append('Description', dept.description || '');
    fd.append('ImageFile', fileInput.files[0]);

    const res = await fetch(`${API_BASE}/Departments/${id}`, {
        method: 'PUT',
        headers: getAuthHeaders(false),
        body: fd
    });

    if (res.ok) {
        closeModal('image-modal');
        loadDepartments(deptState.pageNumber);
    } else {
        errBox.textContent = await parseErrorMessage(res);
        errBox.classList.remove('hidden');
    }
}

// ==================== EMPLOYEES CRUD ([FromBody] JSON) ====================
function getEmpExtraStore() {
    return JSON.parse(localStorage.getItem('lessonapi_emp_extra') || '{}');
}

function saveEmpExtra(email, position, salary) {
    if (!email) return;
    const store = getEmpExtraStore();
    store[email.toLowerCase()] = { position, salary };
    localStorage.setItem('lessonapi_emp_extra', JSON.stringify(store));
}

function resolveEmpFields(emp) {
    const extra = emp.email ? (getEmpExtraStore()[emp.email.toLowerCase()] || {}) : {};
    const position = emp.position || emp.profession || emp.jobTitle || emp.role || emp.specialty || extra.position || '';
    const rawSalary = emp.salary ?? emp.wage ?? emp.amount ?? emp.pay ?? extra.salary;
    const salary = (rawSalary !== undefined && rawSalary !== null && rawSalary !== '') ? rawSalary : '';
    return { position, salary };
}

async function loadEmployees(page = 1) {
    empState.pageNumber = page;
    const search = encodeURIComponent(document.getElementById('emp-search').value.trim());
    const pageSize = document.getElementById('emp-pagesize').value;

    const res = await fetch(`${API_BASE}/Employees?search=${search}&pageNumber=${page}&pageSize=${pageSize}`, {
        headers: getAuthHeaders()
    });

    if (res.status === 401) return logout();
    const data = await res.json();

    const items = data.items || [];
    const totalCount = data.totalCount ?? items.length;
    empState.totalPages = data.totalPages || Math.max(1, Math.ceil(totalCount / pageSize));

    const tbody = document.getElementById('emp-table-body');
    if (items.length === 0) {
        tbody.innerHTML = `<tr><td colspan="6" class="td-muted" style="text-align:center;padding:24px;">Məlumat tapılmadı</td></tr>`;
    } else {
        tbody.innerHTML = items.map(emp => {
            const { position, salary } = resolveEmpFields(emp);
            return `
            <tr>
                <td class="td-bold">${escapeHtml(`${emp.firstName || ''} ${emp.lastName || ''}`.trim())}</td>
                <td class="td-muted">${escapeHtml(position || 'Mütəxəssis')}</td>
                <td class="td-muted">${escapeHtml(emp.email || '-')}</td>
                <td class="td-muted">${salary !== '' ? `${salary} ₼` : '1000 ₼'}</td>
                <td class="td-muted">${escapeHtml(emp.departmentName || emp.department?.name || '-')}</td>
                <td>
                    <div class="actions-group">
                        <button class="btn-outline btn-sm" onclick="viewEmployee(${emp.id})">Bax</button>
                        <button class="btn-outline btn-sm" onclick="openEmpModal(${emp.id})">Redaktə et</button>
                        <button class="btn-outline btn-sm" onclick="deleteEmployee(${emp.id})">Sil</button>
                    </div>
                </td>
            </tr>`;
        }).join('');
    }

    document.getElementById('emp-pagination-info').textContent =
        `${empState.pageNumber} / ${empState.totalPages} səhifə · ${totalCount} nəticə`;
    document.getElementById('emp-prev-btn').disabled = empState.pageNumber <= 1;
    document.getElementById('emp-next-btn').disabled = empState.pageNumber >= empState.totalPages;
}

function changeEmpPage(delta) {
    const next = empState.pageNumber + delta;
    if (next >= 1 && next <= empState.totalPages) loadEmployees(next);
}

async function openEmpModal(id = null) {
    document.getElementById('emp-modal-error').classList.add('hidden');
    document.getElementById('emp-id').value = id || '';
    document.getElementById('emp-modal-title').textContent = id ? 'İşçini redaktə et' : 'Yeni işçi';

    const deptRes = await fetch(`${API_BASE}/Departments?pageNumber=1&pageSize=100`, { headers: getAuthHeaders() });
    const select = document.getElementById('emp-department-id');
    const hint = document.getElementById('no-dept-hint');

    if (deptRes.ok) {
        const deptData = await deptRes.json();
        const deptItems = deptData.items || [];
        select.innerHTML = deptItems
            .map(d => `<option value="${d.id}">${escapeHtml(d.name)}</option>`)
            .join('');
        hint.classList.toggle('hidden', deptItems.length > 0);
    }

    if (id) {
        const res = await fetch(`${API_BASE}/Employees/${id}`, { headers: getAuthHeaders() });
        if (res.ok) {
            const emp = await res.json();
            const { position, salary } = resolveEmpFields(emp);
            document.getElementById('emp-firstname').value = emp.firstName || '';
            document.getElementById('emp-lastname').value = emp.lastName || '';
            document.getElementById('emp-email').value = emp.email || '';
            document.getElementById('emp-position').value = position;
            document.getElementById('emp-salary').value = salary !== '' ? salary : 1000;
            if (emp.departmentId) select.value = emp.departmentId;
        }
    } else {
        document.getElementById('emp-firstname').value = '';
        document.getElementById('emp-lastname').value = '';
        document.getElementById('emp-email').value = '';
        document.getElementById('emp-position').value = '';
        document.getElementById('emp-salary').value = 1000;
    }

    document.getElementById('emp-modal').classList.remove('hidden');
}

async function saveEmployee(e) {
    e.preventDefault();
    const errBox = document.getElementById('emp-modal-error');
    errBox.classList.add('hidden');

    const deptVal = document.getElementById('emp-department-id').value;
    if (!deptVal) {
        errBox.textContent = 'Zəhmət olmasa əvvəlcə "Şöbələr" bölməsində şöbə yaradın.';
        errBox.classList.remove('hidden');
        return;
    }

    const id = document.getElementById('emp-id').value;
    const email = document.getElementById('emp-email').value.trim();
    const position = document.getElementById('emp-position').value.trim();
    const salary = parseFloat(document.getElementById('emp-salary').value || '0');

    const payload = {
        firstName: document.getElementById('emp-firstname').value.trim(),
        lastName: document.getElementById('emp-lastname').value.trim(),
        email,
        position,
        profession: position,
        jobTitle: position,
        salary,
        wage: salary,
        departmentId: parseInt(deptVal, 10)
    };

    const url = id ? `${API_BASE}/Employees/${id}` : `${API_BASE}/Employees`;
    const method = id ? 'PUT' : 'POST';

    const res = await fetch(url, {
        method,
        headers: getAuthHeaders(true),
        body: JSON.stringify(payload)
    });

    if (res.ok) {
        saveEmpExtra(email, position, salary);
        closeModal('emp-modal');
        loadEmployees(empState.pageNumber);
    } else {
        errBox.textContent = await parseErrorMessage(res);
        errBox.classList.remove('hidden');
    }
}

async function viewEmployee(id) {
    const res = await fetch(`${API_BASE}/Employees/${id}`, { headers: getAuthHeaders() });
    if (!res.ok) return;
    const emp = await res.json();
    const { position, salary } = resolveEmpFields(emp);

    document.getElementById('view-modal-title').textContent = `${emp.firstName || ''} ${emp.lastName || ''}`.trim();
    document.getElementById('view-modal-body').innerHTML = `
        <p><strong>Vəzifə (Peşə):</strong> ${escapeHtml(position || 'Mütəxəssis')}</p>
        <p><strong>Email:</strong> ${escapeHtml(emp.email || '-')}</p>
        <p><strong>Maaş:</strong> ${salary !== '' ? `${salary} ₼` : '1000 ₼'}</p>
        <p><strong>Şöbə:</strong> ${escapeHtml(emp.departmentName || emp.department?.name || '-')}</p>
    `;
    document.getElementById('view-modal').classList.remove('hidden');
}

async function deleteEmployee(id) {
    if (!confirm('Bu işçini silmək istədiyinizə əminsiniz?')) return;
    const res = await fetch(`${API_BASE}/Employees/${id}`, {
        method: 'DELETE',
        headers: getAuthHeaders()
    });
    if (res.ok) loadEmployees(empState.pageNumber);
    else alert(await parseErrorMessage(res));
}
// ==================== PRODUCTS ====================
function getLocalProducts() {
    return JSON.parse(localStorage.getItem('lessonapi_products') || '[]');
}

function setLocalProducts(list) {
    localStorage.setItem('lessonapi_products', JSON.stringify(list));
}

function loadProducts() {
    const search = document.getElementById('prod-search').value.trim().toLowerCase();
    let items = getLocalProducts();

    if (search) {
        items = items.filter(p => (p.name || '').toLowerCase().includes(search));
    }

    const tbody = document.getElementById('prod-table-body');
    if (items.length === 0) {
        tbody.innerHTML = `<tr><td colspan="5" class="td-muted" style="text-align:center;padding:24px;">Məhsul tapılmadı. "+ Yeni məhsul" düyməsini sıxın.</td></tr>`;
    } else {
        tbody.innerHTML = items.map(p => `
            <tr>
                <td class="td-bold">${escapeHtml(p.name || '')}</td>
                <td class="td-muted">${escapeHtml(p.category || '-')}</td>
                <td class="td-muted">${p.price ?? 0} ₼</td>
                <td class="td-muted">${p.stock ?? 0} ədəd</td>
                <td>
                    <div class="actions-group">
                        <button class="btn-outline btn-sm" onclick="viewProduct('${p.id}')">Bax</button>
                        <button class="btn-outline btn-sm" onclick="openProdModal('${p.id}')">Redaktə et</button>
                        <button class="btn-outline btn-sm" onclick="deleteProduct('${p.id}')">Sil</button>
                    </div>
                </td>
            </tr>
        `).join('');
    }

    document.getElementById('prod-pagination-info').textContent = `1 / 1 səhifə · ${items.length} nəticə`;
}

function openProdModal(id = null) {
    document.getElementById('prod-id').value = id || '';
    document.getElementById('prod-modal-title').textContent = id ? 'Məhsulu redaktə et' : 'Yeni məhsul';

    if (id) {
        const p = getLocalProducts().find(x => String(x.id) === String(id));
        if (p) {
            document.getElementById('prod-name').value = p.name || '';
            document.getElementById('prod-category').value = p.category || '';
            document.getElementById('prod-price').value = p.price ?? 0;
            document.getElementById('prod-stock').value = p.stock ?? 0;
            document.getElementById('prod-description').value = p.description || '';
        }
    } else {
        document.getElementById('prod-name').value = '';
        document.getElementById('prod-category').value = 'Elektronika';
        document.getElementById('prod-price').value = 100;
        document.getElementById('prod-stock').value = 10;
        document.getElementById('prod-description').value = '';
    }

    document.getElementById('prod-modal').classList.remove('hidden');
}

function saveProduct(e) {
    e.preventDefault();
    const id = document.getElementById('prod-id').value;
    const payload = {
        id: id || Date.now(),
        name: document.getElementById('prod-name').value.trim(),
        category: document.getElementById('prod-category').value.trim(),
        price: parseFloat(document.getElementById('prod-price').value || '0'),
        stock: parseInt(document.getElementById('prod-stock').value || '0', 10),
        description: document.getElementById('prod-description').value.trim()
    };

    const list = getLocalProducts();
    if (id) {
        const idx = list.findIndex(x => String(x.id) === String(id));
        if (idx !== -1) list[idx] = payload;
    } else {
        list.unshift(payload);
    }
    setLocalProducts(list);
    closeModal('prod-modal');
    loadProducts();
}

function viewProduct(id) {
    const p = getLocalProducts().find(x => String(x.id) === String(id));
    if (!p) return;
    document.getElementById('view-modal-title').textContent = p.name;
    document.getElementById('view-modal-body').innerHTML = `
        <p><strong>Kateqoriya:</strong> ${escapeHtml(p.category || '-')}</p>
        <p><strong>Qiymət:</strong> ${p.price} ₼</p>
        <p><strong>Stok sayı:</strong> ${p.stock} ədəd</p>
        <p><strong>Təsvir:</strong> ${escapeHtml(p.description || '-')}</p>
    `;
    document.getElementById('view-modal').classList.remove('hidden');
}

function deleteProduct(id) {
    if (!confirm('Bu məhsulu silmək istədiyinizə əminsiniz?')) return;
    const list = getLocalProducts().filter(x => String(x.id) !== String(id));
    setLocalProducts(list);
    loadProducts();
}

// ==================== HELPERS ====================
function closeModal(modalId) {
    document.getElementById(modalId).classList.add('hidden');
}

function escapeHtml(str) {
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}