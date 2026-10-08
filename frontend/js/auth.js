// UniGram Realistic Authentication & Verification Controller

let currentRegStep = 1;
let forgotUserEmail = '';

// Switch between Sign In and Join Campus
function switchAuthTab(tab) {
    const isLogin = (tab === 'login');
    document.getElementById('loginForm').style.display = isLogin ? 'block' : 'none';
    document.getElementById('registerForm').style.display = isLogin ? 'none' : 'block';
    document.getElementById('forgotPasswordView').style.display = 'none';

    document.getElementById('tabLoginBtn').classList.toggle('active', isLogin);
    document.getElementById('tabRegisterBtn').classList.toggle('active', !isLogin);
    
    // Show demo bar only on login tab
    const demoBar = document.getElementById('authDemoBar');
    if (demoBar) demoBar.style.display = isLogin ? 'block' : 'none';

    if (!isLogin && currentRegStep === 1) {
        goToRegStep(1);
    }
}

// Password Visibility Toggle (Show / Hide Eye)
function togglePasswordVisibility(inputId, iconId) {
    const input = document.getElementById(inputId);
    const icon = document.getElementById(iconId);
    if (!input || !icon) return;

    if (input.type === 'password') {
        input.type = 'text';
        icon.className = 'fa-regular fa-eye-slash password-toggle-btn';
    } else {
        input.type = 'password';
        icon.className = 'fa-regular fa-eye password-toggle-btn';
    }
}

// Password Strength Evaluation
function evaluatePasswordStrength(password) {
    const bar = document.getElementById('strengthBarFill');
    const text = document.getElementById('strengthBarText');
    if (!bar || !text) return;

    if (!password) {
        bar.style.width = '0%';
        bar.style.backgroundColor = 'transparent';
        text.textContent = 'Password strength: Empty';
        text.style.color = '#94A3B8';
        return;
    }

    let score = 0;
    if (password.length >= 6) score += 25;
    if (password.length >= 8) score += 25;
    if (/[A-Z]/.test(password)) score += 15;
    if (/[0-9]/.test(password)) score += 15;
    if (/[^A-Za-z0-9]/.test(password)) score += 20;

    bar.style.width = `${Math.min(score, 100)}%`;

    if (score < 40) {
        bar.style.backgroundColor = '#EF4444';
        text.textContent = 'Password strength: Weak';
        text.style.color = '#EF4444';
    } else if (score < 70) {
        bar.style.backgroundColor = '#F59E0B';
        text.textContent = 'Password strength: Medium';
        text.style.color = '#F59E0B';
    } else {
        bar.style.backgroundColor = '#10B981';
        text.textContent = 'Password strength: Strong & Secure';
        text.style.color = '#34D399';
    }
}

// Live Password Match Check
function checkPasswordMatch() {
    const p1 = document.getElementById('regPassword').value;
    const p2 = document.getElementById('regConfirmPassword').value;
    const msg = document.getElementById('passwordMatchMsg');
    if (!msg) return;

    if (!p2) {
        msg.textContent = '';
        return;
    }

    if (p1 === p2) {
        msg.textContent = '✓ Passwords match';
        msg.style.color = '#34D399';
    } else {
        msg.textContent = '✗ Passwords do not match';
        msg.style.color = '#EF4444';
    }
}

// 6-Digit OTP Box Auto-Advance & Paste Handling
function handleOtpBoxInput(index, event) {
    const input = event.target;
    let val = input.value;

    // Handle full 6-digit paste
    if (val.length > 1) {
        val = val.replace(/\D/g, '');
        for (let i = 0; i < 6; i++) {
            const box = document.getElementById(`otpBox${i + 1}`);
            if (box && val[i]) {
                box.value = val[i];
            }
        }
        syncOtpValue();
        const lastBox = document.getElementById('otpBox6');
        if (lastBox) lastBox.focus();
        return;
    }

    // Auto advance to next box
    if (val && index < 6) {
        const nextBox = document.getElementById(`otpBox${index + 1}`);
        if (nextBox) nextBox.focus();
    }

    syncOtpValue();
}

function handleOtpBoxKeyDown(index, event) {
    if (event.key === 'Backspace' && !event.target.value && index > 1) {
        const prevBox = document.getElementById(`otpBox${index - 1}`);
        if (prevBox) {
            prevBox.focus();
            prevBox.value = '';
        }
    }
}

function syncOtpValue() {
    let otp = '';
    for (let i = 1; i <= 6; i++) {
        const box = document.getElementById(`otpBox${i}`);
        if (box) otp += box.value;
    }
    const hiddenOtp = document.getElementById('regOtp');
    if (hiddenOtp) hiddenOtp.value = otp;
}

// Multi-Step Registration Wizard Navigation
function goToRegStep(step) {
    currentRegStep = step;

    // Hide all step panels
    document.getElementById('regStep1').style.display = (step === 1) ? 'block' : 'none';
    document.getElementById('regStep2').style.display = (step === 2) ? 'block' : 'none';
    document.getElementById('regStep3').style.display = (step === 3) ? 'block' : 'none';

    // Update Progress Indicator Bubbles & Lines
    for (let i = 1; i <= 3; i++) {
        const bubble = document.getElementById(`stepBubble${i}`);
        if (bubble) {
            bubble.classList.toggle('active', i === step);
            bubble.classList.toggle('completed', i < step);
            if (i < step) {
                bubble.innerHTML = '<i class="fa-solid fa-check"></i>';
            } else {
                bubble.textContent = i;
            }
        }
    }

    const line1 = document.getElementById('stepLine1');
    const line2 = document.getElementById('stepLine2');
    if (line1) line1.classList.toggle('active', step > 1);
    if (line2) line2.classList.toggle('active', step > 2);
}

// Live University Domain Check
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
            statusMsg.style.color = '#34D399';
        } else {
            statusMsg.textContent = `✗ ${res.message}`;
            statusMsg.style.color = '#EF4444';
        }
    } catch (err) {
        statusMsg.textContent = 'Error validating university domain.';
        statusMsg.style.color = '#EF4444';
    }
}

// Request OTP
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

        // Show OTP box area & proceed button
        document.getElementById('otpInputArea').style.display = 'block';
        btn.style.display = 'none';
        document.getElementById('btnProceedToStep2').style.display = 'flex';

        if (res.demo_otp) {
            document.getElementById('previewOtpCode').textContent = res.demo_otp;
            // Pre-fill OTP boxes for convenience
            for (let i = 0; i < 6; i++) {
                const box = document.getElementById(`otpBox${i + 1}`);
                if (box && res.demo_otp[i]) box.value = res.demo_otp[i];
            }
            syncOtpValue();
        }

        const firstBox = document.getElementById('otpBox1');
        if (firstBox) firstBox.focus();
    } catch (err) {
        showToast(err.message, 'error');
    } finally {
        btn.disabled = false;
        btn.innerHTML = '<span>Verify Email & Send Code</span> <i class="fa-solid fa-paper-plane"></i>';
    }
}

// Live Custom Username Availability Check
let usernameCheckTimeout = null;
async function checkCustomUsernameAvailability() {
    const usernameInput = document.getElementById('regUsername');
    const statusMsg = document.getElementById('usernameStatusMsg');
    if (!usernameInput || !statusMsg) return;

    const val = usernameInput.value.trim().toLowerCase();
    if (!val) {
        statusMsg.textContent = '';
        return;
    }

    if (val.length < 3) {
        statusMsg.textContent = '✗ Username must be at least 3 characters.';
        statusMsg.style.color = '#EF4444';
        return;
    }

    if (!/^[a-zA-Z0-9_]+$/.test(val)) {
        statusMsg.textContent = '✗ Only letters, numbers, and underscores allowed.';
        statusMsg.style.color = '#EF4444';
        return;
    }

    statusMsg.textContent = 'Checking availability...';
    statusMsg.style.color = '#94A3B8';

    clearTimeout(usernameCheckTimeout);
    usernameCheckTimeout = setTimeout(async () => {
        try {
            const res = await API.get(`/auth/check-username?username=${encodeURIComponent(val)}`);
            if (res.available) {
                statusMsg.textContent = `✓ @${val} is available!`;
                statusMsg.style.color = '#34D399';
            } else {
                statusMsg.textContent = `✗ @${val} is already taken.`;
                statusMsg.style.color = '#EF4444';
            }
        } catch (e) {
            statusMsg.textContent = '';
        }
    }, 300);
}

// Submit Full Registration
async function handleRegisterSubmit(e) {
    e.preventDefault();
    syncOtpValue();

    const otp = document.getElementById('regOtp').value.trim();
    if (otp.length < 6) {
        showToast('Please enter the 6-digit verification code sent to your email.', 'error');
        goToRegStep(1);
        return;
    }

    const username = document.getElementById('regUsername').value.trim().toLowerCase();
    if (!username || username.length < 3) {
        showToast('Please enter a valid unique username (at least 3 characters).', 'error');
        goToRegStep(2);
        return;
    }

    const dob = document.getElementById('regDob').value;
    if (!dob) {
        showToast('Please select your Date of Birth.', 'error');
        goToRegStep(2);
        return;
    }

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
        username: username,
        email: document.getElementById('regEmail').value.trim(),
        dob: dob,
        student_id: document.getElementById('regStudentId').value.trim(),
        password: password,
        otp: otp,
        department: document.getElementById('regDepartment').value,
        course: document.getElementById('regCourse').value.trim(),
        year: document.getElementById('regYear').value
    };

    const submitBtn = document.getElementById('btnCompleteReg');
    submitBtn.disabled = true;
    submitBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Creating Verified Account...';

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
        submitBtn.innerHTML = '<i class="fa-solid fa-circle-check"></i> <span>Complete Verified Registration</span>';
    }
}

// Submit Login Form
async function handleLoginSubmit(e) {
    e.preventDefault();
    const login = document.getElementById('loginInput').value.trim();
    const password = document.getElementById('loginPassword').value;

    const submitBtn = document.getElementById('loginSubmitBtn');
    submitBtn.disabled = true;
    submitBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Authenticating with Campus Directory...';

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
        submitBtn.innerHTML = '<span>Sign In to UniGram</span> <i class="fa-solid fa-arrow-right"></i>';
    }
}

// 1-Click Fast Demo Login
async function quickLoginDemo(username, password) {
    try {
        const res = await API.post('/auth/login', { login: username, password });
        API.setToken(res.token);
        State.setCurrentUser(res.user);
        closeModal('authModal');
        showToast(`Welcome back, ${res.user.full_name}! (${res.user.role.toUpperCase()})`, 'success');
        await bootstrapApp();
    } catch (err) {
        showToast(err.message, 'error');
    }
}

// Demo Account Switcher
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
    switchAuthTab('login');
}

// Inline Forgot Password Flow
function openInlineForgotFlow() {
    document.getElementById('loginForm').style.display = 'none';
    document.getElementById('registerForm').style.display = 'none';
    document.getElementById('authModeSwitcher').style.display = 'none';
    document.getElementById('authDemoBar').style.display = 'none';
    document.getElementById('forgotPasswordView').style.display = 'block';
    document.getElementById('forgotStep1').style.display = 'block';
    document.getElementById('forgotStep2').style.display = 'none';
}

function closeInlineForgotFlow() {
    document.getElementById('forgotPasswordView').style.display = 'none';
    document.getElementById('authModeSwitcher').style.display = 'flex';
    document.getElementById('authDemoBar').style.display = 'block';
    switchAuthTab('login');
}

async function handleSendForgotOtp() {
    const email = document.getElementById('forgotEmail').value.trim();
    if (!email) {
        showToast('Please enter your university email.', 'error');
        return;
    }

    forgotUserEmail = email;
    const btn = document.getElementById('btnSendForgotOtp');
    btn.disabled = true;
    btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Sending Code...';

    try {
        const res = await API.post('/auth/forgot-password', { email });
        showToast(res.message, 'success');
        document.getElementById('forgotStep1').style.display = 'none';
        document.getElementById('forgotStep2').style.display = 'block';
        if (res.demo_otp) {
            document.getElementById('previewForgotOtp').textContent = res.demo_otp;
            document.getElementById('forgotOtpInput').value = res.demo_otp;
        }
    } catch (err) {
        showToast(err.message, 'error');
    } finally {
        btn.disabled = false;
        btn.innerHTML = '<span>Send Reset Code</span> <i class="fa-solid fa-paper-plane"></i>';
    }
}

async function handleSubmitNewPassword() {
    const otp = document.getElementById('forgotOtpInput').value.trim();
    const newPassword = document.getElementById('forgotNewPassword').value;

    if (!otp || otp.length < 6) {
        showToast('Please enter the 6-digit reset code.', 'error');
        return;
    }
    if (!newPassword || newPassword.length < 6) {
        showToast('Password must be at least 6 characters.', 'error');
        return;
    }

    const btn = document.getElementById('btnSubmitNewPassword');
    btn.disabled = true;
    btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Updating Password...';

    try {
        const res = await API.post('/auth/reset-password', {
            email: forgotUserEmail,
            otp: otp,
            new_password: newPassword
        });
        showToast(res.message, 'success');
        closeInlineForgotFlow();
    } catch (err) {
        showToast(err.message, 'error');
    } finally {
        btn.disabled = false;
        btn.innerHTML = '<span>Update Password & Sign In</span> <i class="fa-solid fa-check"></i>';
    }
}
