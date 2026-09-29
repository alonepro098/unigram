// UniGram Authentication & Verification Module

function switchAuthTab(tab) {
    const isLogin = (tab === 'login');
    document.getElementById('loginForm').style.display = isLogin ? 'block' : 'none';
    document.getElementById('registerForm').style.display = isLogin ? 'none' : 'block';
    
    document.getElementById('tabLoginBtn').classList.toggle('active', isLogin);
    document.getElementById('tabRegisterBtn').classList.toggle('active', !isLogin);
}

// Live Domain Validator on Registration
async function checkDomainLive() {
    const email = document.getElementById('regEmail').value.trim();
    const statusMsg = document.getElementById('domainStatusMsg');
    if (!email || !email.includes('@')) {
        statusMsg.textContent = '';
        return;
    }

    try {
        const res = await API.post('/auth/verify-domain', { email });
        if (res.valid) {
            statusMsg.textContent = `✓ ${res.message}`;
            statusMsg.className = 'domain-status-msg text-success';
        } else {
            statusMsg.textContent = `✗ ${res.message}`;
            statusMsg.className = 'domain-status-msg text-danger';
        }
    } catch (err) {
        statusMsg.textContent = 'Error verifying university domain.';
        statusMsg.className = 'domain-status-msg text-danger';
    }
}

// Request OTP for Email Verification
async function requestVerificationOtp() {
    const email = document.getElementById('regEmail').value.trim();
    if (!email) {
        showToast('Please enter your university email address.', 'error');
        return;
    }

    const btn = document.getElementById('btnRequestOtp');
    btn.disabled = true;
    btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Verifying University Domain...';

    try {
        const res = await API.post('/auth/send-otp', { email });
        showToast(res.message, 'success');

        // Move to Step 2
        document.getElementById('regStep1').style.display = 'none';
        document.getElementById('regStep2').style.display = 'block';

        if (res.demo_otp) {
            document.getElementById('previewOtpCode').textContent = res.demo_otp;
            document.getElementById('regOtp').value = res.demo_otp;
        }
    } catch (err) {
        showToast(err.message, 'error');
    } finally {
        btn.disabled = false;
        btn.innerHTML = 'Verify Email & Send Code';
    }
}

function backToRegStep1() {
    document.getElementById('regStep1').style.display = 'block';
    document.getElementById('regStep2').style.display = 'none';
}

// Submit Registration Form
async function handleRegisterSubmit(e) {
    e.preventDefault();
    const password = document.getElementById('regPassword').value;
    const confirmPassword = document.getElementById('regConfirmPassword').value;

    if (password !== confirmPassword) {
        showToast('Passwords do not match.', 'error');
        return;
    }

    if (password.length < 6) {
        showToast('Password must be at least 6 characters.', 'error');
        return;
    }

    const payload = {
        full_name: document.getElementById('regFullName').value.trim(),
        email: document.getElementById('regEmail').value.trim(),
        student_id: document.getElementById('regStudentId').value.trim(),
        password: password,
        otp: document.getElementById('regOtp').value.trim(),
        department: document.getElementById('regDepartment').value,
        course: document.getElementById('regCourse').value.trim(),
        year: document.getElementById('regYear').value
    };

    const submitBtn = document.getElementById('btnCompleteReg');
    submitBtn.disabled = true;
    submitBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Creating Account...';

    try {
        const res = await API.post('/auth/register', payload);
        API.setToken(res.token);
        State.setCurrentUser(res.user);
        closeModal('authModal');
        showToast(res.message, 'success');
        await bootstrapApp();
    } catch (err) {
        showToast(err.message, 'error');
    } finally {
        submitBtn.disabled = false;
        submitBtn.innerHTML = 'Create Verified Account';
    }
}

// Handle Login Submit
async function handleLoginSubmit(e) {
    e.preventDefault();
    const login = document.getElementById('loginInput').value.trim();
    const password = document.getElementById('loginPassword').value;

    const submitBtn = document.getElementById('loginSubmitBtn');
    submitBtn.disabled = true;
    submitBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Signing In...';

    try {
        const res = await API.post('/auth/login', { login, password });
        API.setToken(res.token);
        State.setCurrentUser(res.user);
        closeModal('authModal');
        showToast(res.message, 'success');
        await bootstrapApp();
    } catch (err) {
        showToast(err.message, 'error');
    } finally {
        submitBtn.disabled = false;
        submitBtn.innerHTML = 'Sign In to UniGram';
    }
}

// Fast Demo Login
async function quickLoginDemo(username, password) {
    try {
        const res = await API.post('/auth/login', { login: username, password });
        API.setToken(res.token);
        State.setCurrentUser(res.user);
        closeModal('authModal');
        showToast(`Signed in as ${res.user.full_name} (${res.user.role})`, 'success');
        await bootstrapApp();
    } catch (err) {
        showToast(err.message, 'error');
    }
}

// Demo Account Switcher (from Desktop Sidebar)
async function switchDemoAccount(username) {
    const pwds = {
        'alex_chen': 'Student@123',
        'campus_mod': 'Mod@123',
        'campus_admin': 'Admin@123',
        'superadmin': 'SuperAdmin@123'
    };
    await quickLoginDemo(username, pwds[username] || 'Student@123');
}

// Logout
async function handleLogout() {
    try {
        await API.post('/auth/logout', {});
    } catch (e) {}
    API.setToken(null);
    State.currentUser = null;
    showToast('Signed out of UniGram.', 'info');
    openModal('authModal');
}

// Forgot Password Dialog Flow
async function openForgotPasswordFlow() {
    const email = prompt('Enter your registered university email:');
    if (!email) return;

    try {
        const res = await API.post('/auth/forgot-password', { email });
        showToast(res.message, 'success');
        
        const otp = prompt(`Enter the 6-digit reset code sent to ${email} (Demo Code: ${res.demo_otp || 'check server log'}):`);
        if (!otp) return;
        
        const newPassword = prompt('Enter your new password (minimum 6 characters):');
        if (!newPassword || newPassword.length < 6) {
            showToast('Invalid password length.', 'error');
            return;
        }

        const resetRes = await API.post('/auth/reset-password', {
            email,
            otp,
            new_password: newPassword
        });
        showToast(resetRes.message, 'success');
    } catch (err) {
        showToast(err.message, 'error');
    }
}
