import { validData } from './backend/data.mjs';

const storageKey = 'milkData_v3';
const credentialsKey = 'milkSync_v1';
const byId = id => document.getElementById(id);
const snapshot = data => ({ stock: data.stock, history: data.history });
const sameData = (a, b) => JSON.stringify(snapshot(a)) === JSON.stringify(snapshot(b));

async function request({ url, key }, update) {
    const response = await fetch(url + '/api/milk', {
        method: update ? 'PUT' : 'GET',
        headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
        body: update && JSON.stringify(update),
        cache: 'no-store', credentials: 'omit', redirect: 'error',
        signal: AbortSignal.timeout(12000)
    });
    if (response.status === 401) throw new Error('密钥无效');
    if (response.status === 409) throw new Error('云端已变更，请重试');
    if (!response.ok) throw new Error('同步失败，请重试');
    const result = await response.json();
    if (!Number.isSafeInteger(result.version) || result.version < 0 ||
        (result.version === 0 ? result.data !== null : !validData(result.data)) ||
        (update && result.version !== update.version + 1)) throw new Error('云端数据异常');
    return result;
}

export function initSync(read, replace) {
    const panel = byId('sync');
    const status = byId('syncStatus');
    const note = byId('syncNote');
    const form = byId('connect');
    const endpoint = byId('endpoint');
    const password = byId('syncKey');
    const remember = byId('remember');
    const conflict = byId('conflict');
    const disconnect = byId('disconnect');
    let account = {};
    let base = {};
    let busy = false;
    let pendingChoice = null;
    let hasData = false;
    let localFailed = false;
    let revision = 0;
    let lastSaved;
    let unreadable = false;

    function report(message) {
        status.textContent = localFailed ? '本机保存失败，请导出' : message;
    }

    function persist() {
        try {
            // 库存和同步版本一起保存，防止关闭页面后丢失待上传状态。
            const serialized = JSON.stringify({ ...read(), sync: base });
            if (localStorage.getItem(storageKey) !== lastSaved) {
                localFailed = true;
                note.textContent = '其他标签页修改了本机数据。请导出本页备份，再刷新核对。';
                panel.open = true;
                return;
            }
            localStorage.setItem(storageKey, serialized);
            lastSaved = serialized;
            localFailed = false;
        } catch {
            localFailed = true;
        }
    }

    function save() {
        hasData = true;
        revision++;
        base.dirty = true;
        persist();
        report(account.url ? '本机有待同步记录' : '仅保存在本机');
        if (account.key && !pendingChoice && !busy && !localFailed) sync(account);
    }

    function connected(auth) {
        account = auth;
        endpoint.value = auth.url;
        endpoint.readOnly = true;
        disconnect.hidden = false;
        password.value = auth.key || '';
        try {
            localStorage.setItem(credentialsKey, JSON.stringify(
                remember.checked ? auth : { url: auth.url }
            ));
        } catch {
            note.textContent = '无法记住连接信息，请另存地址和密钥。';
        }
    }

    function accept(remote) {
        replace(snapshot(remote.data));
        hasData = true;
        base = { url: account.url, version: remote.version, dirty: false };
        persist();
        report('已同步');
        note.textContent = '库存和最近 50 条记录已保存到你的数据库。请另存地址和密钥，以便换设备时恢复。';
    }

    async function sync(auth, overwriteVersion) {
        if (busy || !auth.key || localFailed) return;
        busy = true;
        const start = revision;
        for (const element of form.elements) element.disabled = true;
        report('同步中…');
        try {
            let version = overwriteVersion;
            if (version === undefined) {
                const remote = await request(auth);
                connected(auth);
                const known = base.url === auth.url && base.version > 0;
                if (remote.data) {
                    if (!hasData || sameData(read(), remote.data) ||
                        (known && !base.dirty && remote.version >= base.version)) {
                        accept(remote);
                        return;
                    }
                    if (!known || remote.version !== base.version) {
                        pendingChoice = remote;
                        conflict.hidden = false;
                        panel.open = true;
                        report('请核对两份记录');
                        note.textContent = '云端有 ' + remote.data.stock.length + ' 包、' +
                            remote.data.history.length + ' 条记录，与本机不同。请先导出本机备份，再选择保留哪一份。';
                        return;
                    }
                } else if (!confirm('云端目前为空。确认将本机的 ' + read().stock.length +
                    ' 包和 ' + read().history.length + ' 条记录保存到云端吗？')) {
                    report('尚未上传');
                    return;
                }
                version = remote.version;
            }

            const sent = revision;
            const result = await request(auth, { version, data: read() });
            if (sent === revision) {
                accept(result);
            } else {
                base = { url: auth.url, version: result.version, dirty: true };
                persist();
            }
        } catch (error) {
            report(error.constructor === Error ? error.message : '未同步，请重试');
            note.textContent = '请检查网络、地址和密钥后重新同步。同步成功前，请勿清除浏览器数据。';
        } finally {
            busy = false;
            for (const element of form.elements) element.disabled = false;
            if (localFailed) report();
            else if (revision !== start && base.dirty && !pendingChoice && account.key) sync(account);
        }
    }

    form.onsubmit = event => {
        event.preventDefault();
        const url = new URL(endpoint.value);
        if (url.protocol !== 'https:' || url.username || url.password || url.port ||
            !url.hostname.endsWith('.workers.dev') || !['/', '/api/milk'].includes(url.pathname)) {
            alert('请填写你自己部署的 HTTPS 地址，例如 https://milk-api.example.workers.dev');
            return;
        }
        pendingChoice = null;
        conflict.hidden = true;
        sync({ url: url.origin, key: password.value.trim() });
    };

    disconnect.onclick = () => {
        if (!confirm('断开后将停止同步，并移除此浏览器保存的密钥。两边已有的记录都会保留。')) return;
        localStorage.removeItem(credentialsKey);
        account = {};
        endpoint.readOnly = false;
        form.reset();
        pendingChoice = null;
        disconnect.hidden = conflict.hidden = true;
        report('仅保存在本机');
        note.textContent = '已断开。再次连接时请填写地址和密钥。';
    };

    byId('useRemote').onclick = () => {
        if (!confirm('确认用云端记录替换本机库存和记录？')) return;
        accept(pendingChoice);
        pendingChoice = null;
        conflict.hidden = true;
    };
    byId('useLocal').onclick = () => {
        if (!confirm('确认用本机库存和记录覆盖云端？')) return;
        const version = pendingChoice.version;
        pendingChoice = null;
        conflict.hidden = true;
        sync(account, version);
    };

    byId('exportData').onclick = () => {
        const source = unreadable ? lastSaved : JSON.stringify(snapshot(read()), null, 2);
        const blob = new Blob([source], { type: 'application/json' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = 'milk-' + new Date().toISOString().slice(0, 10) + '.json';
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 30000);
    };
    const file = byId('backupFile');
    byId('importData').onclick = () => file.click();
    file.onchange = async () => {
        const backup = file.files[0];
        file.value = '';
        if (!backup) return;
        try {
            if (backup.size > 256000) throw new Error();
            const data = JSON.parse(await backup.text());
            if (!validData(data)) throw new Error();
            if (!confirm('恢复为 ' + data.stock.length + ' 包和 ' + data.history.length +
                ' 条记录？这会替换本机数据，连接后也会同步到云端。')) return;
            replace(snapshot(data));
            save();
        } catch {
            alert('备份格式不正确，现有数据未更改。');
        }
    };

    try {
        lastSaved = localStorage.getItem(storageKey);
        if (lastSaved !== null) {
            const data = JSON.parse(lastSaved);
            if (!validData(data)) throw new Error();
            hasData = true;
            base = data.sync || {};
            replace(snapshot(data));
        }
    } catch {
        unreadable = true;
        panel.open = true;
        status.textContent = '无法读取本机记录';
        note.textContent = '为保护旧记录，已暂停编辑。请导出原始数据，检查浏览器存储权限。';
        byId('exportData').disabled = !lastSaved;
        byId('importData').disabled = true;
        for (const element of form.elements) element.disabled = true;
        return null;
    }
    const resume = () => {
        if (account.key && !pendingChoice && !busy) sync(account);
    };
    window.addEventListener('online', resume);
    document.addEventListener('visibilitychange', () => {
        if (!document.hidden) resume();
    });
    try {
        const saved = JSON.parse(localStorage.getItem(credentialsKey));
        if (saved?.url && /^https:\/\/[a-z0-9.-]+\.workers\.dev$/.test(saved.url)) {
            remember.checked = Boolean(saved.key);
            connected(saved);
            report('输入密钥同步');
            resume();
        }
    } catch {
        report('请重新连接');
    }
    return { save };
}
