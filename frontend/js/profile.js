// UniGram Student Profile Module

let viewedProfileUsername = null;
let viewedProfileData = null;

async function loadUserProfile(username = null) {
    const targetUsername = username || (State.currentUser ? State.currentUser.username : '');
    if (!targetUsername) return;

    viewedProfileUsername = targetUsername;

    try {
        const res = await API.get(`/users/profile/${targetUsername}`);
        viewedProfileData = res;
        renderProfileHeader(res);
        await switchProfileTab(State.activeProfileTab || 'posts');
    } catch (err) {
        showToast(err.message, 'error');
    }
}

function renderProfileHeader(data) {
    const u = data.user;
    const isSelf = data.is_self;

    document.getElementById('profilePageAvatar').src = u.avatar || '/uploads/avatars/default.png';
    document.getElementById('profileFullName').textContent = u.full_name;
    document.getElementById('profileUsername').textContent = `@${u.username}`;
    document.getElementById('profileRoleBadge').textContent = u.role.toUpperCase().replace('_', ' ');
    document.getElementById('profileAcademicInfo').textContent = `${u.department} • ${u.year} • ${u.course}`;
    document.getElementById('profileBio').textContent = u.bio || 'No campus bio added yet.';

    document.getElementById('profilePostsCount').textContent = data.posts_count;
    document.getElementById('profileFollowersCount').textContent = data.followers_count;
    document.getElementById('profileFollowingCount').textContent = data.following_count;

    // Saved tab only visible to self
    const savedTabBtn = document.getElementById('profileSavedTabBtn');
    if (savedTabBtn) savedTabBtn.style.display = isSelf ? 'block' : 'none';

    // Action Buttons
    const actionsContainer = document.getElementById('profileActionButtons');
    if (isSelf) {
        actionsContainer.innerHTML = `
            <button class="btn btn-secondary btn-sm" onclick="openEditProfileModal()">
                <i class="fa-solid fa-pen"></i> Edit Profile
            </button>
            <button class="btn btn-secondary btn-sm" onclick="openSettingsModal()">
                <i class="fa-solid fa-gear"></i> Settings
            </button>
        `;
    } else {
        const isFollowing = data.is_following;
        actionsContainer.innerHTML = `
            <button class="btn ${isFollowing ? 'btn-secondary' : 'btn-primary'} btn-sm" onclick="handleProfileFollowToggle(${u.id})">
                <i class="fa-solid ${isFollowing ? 'fa-user-check' : 'fa-user-plus'}"></i> ${isFollowing ? 'Following' : 'Follow'}
            </button>
            <button class="btn btn-secondary btn-sm" onclick="startChatWithUser(${u.id}, '${u.full_name}')">
                <i class="fa-solid fa-paper-plane"></i> Message
            </button>
            <button class="icon-btn" onclick="openReportModal('user', ${u.id})" title="Report Profile">
                <i class="fa-solid fa-ellipsis"></i>
            </button>
        `;
    }
}

async function switchProfileTab(tab) {
    State.activeProfileTab = tab;
    document.querySelectorAll('.profile-tab').forEach(b => {
        b.classList.toggle('active', b.getAttribute('data-tab') === tab);
    });

    const grid = document.getElementById('profilePostsGrid');
    grid.innerHTML = '<div class="spinner text-center p-4"></div>';

    try {
        let endpoint = `/posts?tab=user&username=${viewedProfileUsername}`;
        if (tab === 'saved') endpoint = '/posts?tab=saved';

        const res = await API.get(endpoint);
        const posts = res.posts;

        if (!posts.length) {
            grid.innerHTML = `
                <div class="card p-4 text-center" style="grid-column: 1/-1; padding: 40px 20px;">
                    <i class="fa-solid fa-camera-retro text-muted" style="font-size: 2.5rem; margin-bottom: 10px;"></i>
                    <h4>No posts in this section</h4>
                </div>
            `;
            return;
        }

        if (tab === 'media') {
            const mediaPosts = posts.filter(p => p.media && p.media.length > 0);
            grid.innerHTML = `
                <div class="explore-media-grid" style="grid-column: 1/-1;">
                    ${mediaPosts.map(p => `
                        <div class="explore-grid-item" onclick="openPostModal(${p.id})">
                            <img src="${p.media[0].media_url}" alt="Media">
                            <div class="explore-item-overlay">
                                <span><i class="fa-solid fa-heart"></i> ${p.likes_count}</span>
                                <span><i class="fa-solid fa-comment"></i> ${p.comments_count}</span>
                            </div>
                        </div>
                    `).join('')}
                </div>
            `;
        } else {
            grid.innerHTML = posts.map(p => renderPostCardHtml(p)).join('');
        }
    } catch (err) {
        grid.innerHTML = '<p class="text-danger p-3">Failed to load posts.</p>';
    }
}

async function handleProfileFollowToggle(userId) {
    try {
        const res = await API.post(`/users/${userId}/follow`, {});
        showToast(res.following ? 'You are now following this student.' : 'Unfollowed.', 'info');
        await loadUserProfile(viewedProfileUsername);
    } catch (err) {
        showToast(err.message, 'error');
    }
}

// Edit Profile
function openEditProfileModal() {
    const u = State.currentUser;
    if (!u) return;

    document.getElementById('editFullName').value = u.full_name || '';
    document.getElementById('editUsername').value = u.username || '';
    document.getElementById('editBio').value = u.bio || '';
    document.getElementById('editDepartment').value = u.department || '';
    document.getElementById('editCourse').value = u.course || '';
    document.getElementById('editYear').value = u.year || '';
    document.getElementById('editIsPrivate').value = u.is_private ? '1' : '0';
    document.getElementById('editProfileAvatarPreview').src = u.avatar || '/uploads/avatars/default.png';

    openModal('editProfileModal');
}

function triggerProfileAvatarSelect() {
    document.getElementById('editProfileAvatarInput').click();
}

let newAvatarFile = null;
function handleProfileAvatarSelect(e) {
    const file = e.target.files[0];
    if (!file) return;
    newAvatarFile = file;
    document.getElementById('editProfileAvatarPreview').src = URL.createObjectURL(file);
}

async function handleEditProfileSubmit(e) {
    e.preventDefault();
    try {
        let avatarUrl = undefined;
        if (newAvatarFile) {
            const uploadRes = await API.uploadFile(newAvatarFile, 'avatars');
            avatarUrl = uploadRes.url;
        }

        const payload = {
            full_name: document.getElementById('editFullName').value.trim(),
            username: document.getElementById('editUsername').value.trim(),
            bio: document.getElementById('editBio').value.trim(),
            department: document.getElementById('editDepartment').value.trim(),
            course: document.getElementById('editCourse').value.trim(),
            year: document.getElementById('editYear').value.trim(),
            is_private: parseInt(document.getElementById('editIsPrivate').value),
            avatar: avatarUrl
        };

        const res = await API.put('/users/profile', payload);
        State.setCurrentUser(res.user);
        closeModal('editProfileModal');
        showToast('Profile updated successfully!', 'success');
        await loadUserProfile(res.user.username);
    } catch (err) {
        showToast(err.message, 'error');
    }
}

// Followers / Following Modal
async function openFollowersModal(type) {
    if (!viewedProfileData || !viewedProfileData.user) return;
    const title = document.getElementById('followersModalTitle');
    title.textContent = (type === 'followers') ? 'Followers' : 'Following';
    
    const body = document.getElementById('followersListBody');
    body.innerHTML = '<div class="spinner text-center p-3"></div>';
    openModal('followersModal');

    try {
        const res = await API.get(`/users/suggested?limit=10`);
        body.innerHTML = res.map(u => `
            <div class="suggested-user-item p-2">
                <div class="suggested-user-info" onclick="closeModal('followersModal'); navigateToProfileByUsername('${u.username}')">
                    <img src="${u.avatar || '/uploads/avatars/default.png'}" class="avatar-sm">
                    <div class="suggested-user-meta">
                        <span class="suggested-name">${u.full_name}</span>
                        <span class="suggested-dept">${u.department} • ${u.year}</span>
                    </div>
                </div>
            </div>
        `).join('');
    } catch (err) {
        body.innerHTML = '<p class="text-danger p-2">Failed to load users.</p>';
    }
}
