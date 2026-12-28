// Daily Tasks is rendered separately from the dashboard's module registry.
(() => {
    'use strict';
    const hub = document.querySelector('.os-hub-body');
    if (!hub || !window.oaDashboard) return;
    const url = window.oaDashboard.url;
    if ([...hub.querySelectorAll('.os-hub-quick-action-pill')].some(link => link.href === url)) return;

    const link = document.createElement('a');
    link.href = url;
    link.className = 'os-hub-quick-action-pill';
    link.style.setProperty('--action-color', '#064ad9');
    link.innerHTML = '<span class="dashicons dashicons-clock" aria-hidden="true"></span>' +
        '<span class="os-hub-quick-action-label" dir="rtl">دوامي</span>';

    // Some employees have no teacher tasks. Keep the shortcut outside the
    // replaceable pinned-actions tray so pinning another item cannot erase it.
    const daily = hub.querySelector('.os-hub-quick-actions-list:not(#os-hub-quick-actions-list)');
    if (daily) {
        daily.prepend(link);
    } else {
        const section = document.createElement('div');
        section.className = 'os-hub-quick-actions-section';
        section.append(link);
        hub.prepend(section);
    }
})();
