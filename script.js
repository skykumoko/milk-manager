// file: script.js
const MilkManager = (() => {
    const config = {
        containerId: '#milkManager',
        elements: {
            counter: '#milkCounter',
            progress: '#milkProgress',
            display: '#milkDisplay',
            history: '#historyLog',
            undoBtn: '#undoBtn',
            resetBtn: '#resetBtn',
            customInput: '#customAmount',
            manualBtn: '#manualBtn',
            manualPanel: '#manualPanel',
            manualDate: '#manualDate',
            manualTime: '#manualTime',
            manualAmount: '#manualAmount',
            manualConfirmBtn: '#manualConfirmBtn',
            manualCancelBtn: '#manualCancelBtn'
        },
        storageKey: 'milkData_v3',
        progressScale: 16,
        visualRows: 2,
        baseFontSize: 26,
        minFontSize: 11,
        gridGap: 8
    };

    let state = {
        stock: [],
        history: []
    };

    const dom = {};
    let baseItemSize = null;

    const init = () => {
        try {
            dom.container = document.querySelector(config.containerId);
            dom.counter = document.querySelector(config.elements.counter);
            dom.progress = document.querySelector(config.elements.progress);
            dom.display = document.querySelector(config.elements.display);
            dom.history = document.querySelector(config.elements.history);
            dom.undoBtn = document.querySelector(config.elements.undoBtn);
            dom.resetBtn = document.querySelector(config.elements.resetBtn);
            dom.customInput = document.querySelector(config.elements.customInput);
            dom.manualBtn = document.querySelector(config.elements.manualBtn);
            dom.manualPanel = document.querySelector(config.elements.manualPanel);
            dom.manualDate = document.querySelector(config.elements.manualDate);
            dom.manualTime = document.querySelector(config.elements.manualTime);
            dom.manualAmount = document.querySelector(config.elements.manualAmount);
            dom.manualConfirmBtn = document.querySelector(config.elements.manualConfirmBtn);
            dom.manualCancelBtn = document.querySelector(config.elements.manualCancelBtn);

            baseItemSize = measureBaseItemSize();
            dom.display.style.height = `${baseItemSize.height * config.visualRows + config.gridGap * (config.visualRows - 1)}px`;

            loadData();
            bindEvents();
            render();
        } catch (error) {
            showError('系统初始化失败，请刷新页面');
            console.error('初始化错误:', error);
        }
    };

    const loadData = () => {
        try {
            const saved = localStorage.getItem(config.storageKey);
            if (saved) {
                const data = JSON.parse(saved);
                state.stock = data.stock || resetStock();
                state.history = data.history || [];
            } else {
                resetSystem();
            }
        } catch (e) {
            console.warn('加载数据失败，重置系统');
            resetSystem();
        }
    };

    const resetStock = () => Array(3).fill('🥛');

    const resetSystem = () => {
        state = {
            stock: resetStock(),
            history: []
        };
    };

    const bindEvents = () => {
        dom.container.addEventListener('click', (e) => {
            const btn = e.target.closest('button');
            if (!btn) return;

            if (btn.classList.contains('add-btn')) {
                handleAdd(parseInt(btn.dataset.amount, 10));
            } else if (btn.classList.contains('remove-btn')) {
                handleDrink(parseInt(btn.dataset.amount, 10));
            } else if (btn.id === 'customAddBtn') {
                handleCustomAdd();
            } else if (btn.id === 'undoBtn') {
                undoAction();
            } else if (btn.id === 'resetBtn') {
                handleReset();
            } else if (btn.id === 'manualBtn') {
                toggleManualPanel();
            } else if (btn.classList.contains('manual-type-btn')) {
                dom.manualPanel.querySelectorAll('.manual-type-btn').forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
            } else if (btn.id === 'manualConfirmBtn') {
                handleManualRecord();
            } else if (btn.id === 'manualCancelBtn') {
                closeManualPanel();
            }
        });

        dom.customInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                handleCustomAdd();
            }
        });

        window.addEventListener('resize', layoutMilkVisual);
    };

    const measureBaseItemSize = () => {
        const probe = document.createElement('div');
        probe.className = 'milk-item';
        probe.style.position = 'absolute';
        probe.style.visibility = 'hidden';
        probe.style.fontSize = `${config.baseFontSize}px`;
        probe.textContent = '🥛';
        document.body.appendChild(probe);
        const size = { width: probe.offsetWidth, height: probe.offsetHeight };
        document.body.removeChild(probe);
        return size;
    };

    const layoutMilkVisual = () => {
        const styles = getComputedStyle(dom.display);
        const paddingX = parseFloat(styles.paddingLeft) + parseFloat(styles.paddingRight);
        const innerWidth = dom.display.clientWidth - paddingX;
        const colsAtBase = Math.max(1, Math.floor((innerWidth + config.gridGap) / (baseItemSize.width + config.gridGap)));

        const count = state.stock.length;
        let cols = colsAtBase;
        let fontSize = config.baseFontSize;

        if (count > colsAtBase * config.visualRows) {
            cols = Math.ceil(count / config.visualRows);
            fontSize = Math.max(config.minFontSize, config.baseFontSize * (colsAtBase / cols));
        }

        dom.display.style.setProperty('--cols', cols);
        dom.display.style.setProperty('--item-font', `${fontSize}px`);
    };

    const handleReset = () => {
        const confirmed = confirm('确定要清空所有数据吗？记录和库存都会归零，此操作无法撤销。');
        if (!confirmed) return;
        state = { stock: [], history: [] };
        saveAndRender();
    };

    const handleCustomAdd = () => {
        const amount = parseInt(dom.customInput.value, 10);
        if (!Number.isInteger(amount) || amount <= 0 || amount > 99) {
            dom.customInput.classList.add('input-error');
            setTimeout(() => dom.customInput.classList.remove('input-error'), 300);
            return;
        }
        handleAdd(amount);
        dom.customInput.value = '';
    };

    const handleAdd = (amount) => {
        state.stock.push(...Array(amount).fill('🥛'));
        recordHistory('add', amount);
        saveAndRender();
    };

    const handleDrink = (amount) => {
        if (amount > state.stock.length) {
            alert('🥛 库存不足！');
            return;
        }
        state.stock.splice(0, amount);
        recordHistory('drink', amount);
        saveAndRender();
    };

    const undoAction = () => {
        if (state.history.length === 0) return;

        const last = state.history.pop();
        if (last.type === 'add') {
            state.stock.splice(-last.amount);
        } else {
            state.stock.unshift(...Array(last.amount).fill('🥛'));
        }
        saveAndRender();
    };

    const toggleManualPanel = () => {
        const isOpen = dom.manualPanel.classList.toggle('open');
        if (isOpen) {
            const now = new Date();
            dom.manualDate.value = now.toISOString().slice(0, 10);
            dom.manualTime.value = now.toTimeString().slice(0, 5);
            dom.manualAmount.value = '1';
        }
    };

    const closeManualPanel = () => {
        dom.manualPanel.classList.remove('open');
    };

    const handleManualRecord = () => {
        const date = dom.manualDate.value;
        const time = dom.manualTime.value;
        const amount = parseInt(dom.manualAmount.value, 10);
        const activeTypeBtn = dom.manualPanel.querySelector('.manual-type-btn.active');
        const type = activeTypeBtn ? activeTypeBtn.dataset.type : 'drink';

        if (!date || !time) {
            alert('请选择日期和时间');
            return;
        }
        if (!Number.isInteger(amount) || amount <= 0 || amount > 99) {
            dom.manualAmount.classList.add('input-error');
            setTimeout(() => dom.manualAmount.classList.remove('input-error'), 300);
            return;
        }

        if (type === 'drink' && amount > state.stock.length) {
            alert('🥛 库存不足！');
            return;
        }

        if (type === 'add') {
            state.stock.push(...Array(amount).fill('🥛'));
        } else {
            state.stock.splice(0, amount);
        }

        const dt = new Date(`${date}T${time}`);
        const timeStr = dt.toLocaleString('zh-CN', {
            hour12: false,
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit'
        });

        state.history.push({ type, amount, time: timeStr });
        closeManualPanel();
        saveAndRender();
    };

    const recordHistory = (type, amount) => {
        state.history.push({
            type,
            amount,
            time: new Date().toLocaleString('zh-CN', {
                hour12: false,
                year: 'numeric',
                month: '2-digit',
                day: '2-digit',
                hour: '2-digit',
                minute: '2-digit',
                second: '2-digit'
            })
        });
    };

    const saveAndRender = () => {
        saveData();
        render();
    };

    const render = () => {
        // 更新计数器
        dom.counter.innerHTML = `🥛 当前余量：${state.stock.length}包 ${
            state.stock.length <= 3 ? '<span class="warning">（该补货了！）</span>' : ''
        }`;

        // 更新进度条
        const percent = Math.min(100, Math.round((state.stock.length / config.progressScale) * 100));
        dom.progress.style.width = `${percent}%`;

        // 更新牛奶图标（固定2行高度，超出时自动缩小）
        layoutMilkVisual();
        dom.display.innerHTML = state.stock.map(() =>
            '<div class="milk-item">🥛</div>'
        ).join('');

        // 更新历史记录
        const recentHistory = state.history.slice(-5).reverse();
        dom.history.innerHTML = `
            <div class="history-title">📋 操作记录（最近5条）</div>
            ${recentHistory.map(record => `
                <div class="record-item ${record.type}">
                    ${record.type === 'add' ? '🛒' : '🥤'}
                    <span class="timestamp">${record.time}</span>
                    <span class="${record.type}-text">
                        ${record.type === 'add' ? '补货' : '喝掉'} ${record.amount} 包
                    </span>
                </div>
            `).join('') || '<div class="empty">~ 暂无记录 ~</div>'}
        `;

        // 更新撤销按钮状态
        dom.undoBtn.disabled = state.history.length === 0;
    };

    const saveData = () => {
        try {
            localStorage.setItem(config.storageKey, JSON.stringify({
                stock: state.stock,
                history: state.history.slice(-50)
            }));
        } catch (e) {
            console.error('保存失败:', e);
        }
    };

    const showError = (msg) => {
        dom.container.innerHTML = `
            <div class="error-box">
                ❗ ${msg}
                <button onclick="location.reload()">点击重试</button>
            </div>
        `;
    };

    return { init };
})();

// 启动系统
document.addEventListener('DOMContentLoaded', MilkManager.init);
