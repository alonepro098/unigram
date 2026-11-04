// UniGram Global State Management

const State = {
    currentUser: null,
    activeView: 'feed',
    activeFeedTab: 'all',
    activeProfileTab: 'posts',
    activeAdminTab: 'users',
    
    // Data Caches
    posts: [],
    stories: [],
    events: [],
    clubs: [],
    conversations: [],
    activeConversationId: null,
    
    // Polling interval IDs
    pollInterval: null,

    setCurrentUser(user) {
        this.currentUser = user;
        this.updateUserInterface();
    },

    updateUserInterface() {
        const u = this.currentUser;
        if (!u) return;

        // Update Desktop Sidebar & Feed User Card
        const nameEl = document.getElementById('sidebarUserName');
        const handleEl = document.getElementById('sidebarUserHandle');
        const avatarEl = document.getElementById('sidebarUserAvatar');
        const quickAvatar = document.getElementById('quickPostAvatar');
        const myStoryAvatar = document.getElementById('myStoryAvatar');
        const postModalAvatar = document.getElementById('postModalAvatar');
        const postModalName = document.getElementById('postModalName');
        const feedHandle = document.getElementById('feedUserHandle');
        const feedName = document.getElementById('feedUserName');
        const feedAvatar = document.getElementById('feedUserAvatar');

        const defaultAv = '/uploads/avatars/default.png';
        const setAvatarSafe = (el, src) => {
            if (!el) return;
            el.src = src || defaultAv;
            el.onerror = () => { el.onerror = null; el.src = defaultAv; };
        };

        if (nameEl) nameEl.textContent = u.full_name;
        if (handleEl) handleEl.textContent = `@${u.username}`;
        setAvatarSafe(avatarEl, u.avatar);
        setAvatarSafe(quickAvatar, u.avatar);
        setAvatarSafe(myStoryAvatar, u.avatar);
        setAvatarSafe(postModalAvatar, u.avatar);
        if (postModalName) postModalName.textContent = u.full_name;
        if (feedHandle) feedHandle.textContent = u.username;
        if (feedName) feedName.textContent = u.full_name;
        setAvatarSafe(feedAvatar, u.avatar);

        // Role-based navigation visibility
        const isStaff = ['admin', 'super_admin'].includes(u.role);
        const isMod = ['moderator', 'admin', 'super_admin'].includes(u.role);

        document.querySelectorAll('.admin-only').forEach(el => {
            el.style.display = isStaff ? '' : 'none';
        });

        document.querySelectorAll('.mod-only').forEach(el => {
            el.style.display = isMod ? '' : 'none';
        });

        const annGroup = document.getElementById('announcementCheckboxGroup');
        if (annGroup) annGroup.style.display = isMod ? '' : 'none';
    }
};
