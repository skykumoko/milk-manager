// 保留原有 milkData_v3 的 stock 和 history。旧备份没有到期日和早餐饼。
function validHistory(history) {
    return Array.isArray(history) && history.length <= 50 &&
        history.every(row => row && ['add', 'drink'].includes(row.type) &&
            Number.isInteger(row.amount) && row.amount > 0 && row.amount <= 99 &&
            typeof row.time === 'string' && row.time.length > 0 && row.time.length <= 100);
}

function validDate(date) {
    return date === undefined || date === '' ||
        (typeof date === 'string' && /^[1-9]\d{3}-\d{2}-\d{2}$/.test(date) &&
            Number.isFinite(Date.parse(date)) && new Date(date).toISOString().slice(0, 10) === date);
}

export function validData(value) {
    const cookie = value?.cookie;
    return Array.isArray(value?.stock) && value.stock.length <= 10000 &&
        value.stock.every(item => item === '🥛') && validHistory(value.history) &&
        validDate(value.milkExpiry) && (cookie === undefined ||
            (Number.isInteger(cookie?.qty) && cookie.qty >= 0 && cookie.qty <= 10000 &&
                validDate(cookie.expiry) && validHistory(cookie.history)));
}

// 只带入库存字段，避免备份、同步时附带浏览器的连接信息。
export function snapshot(data) {
    const history = rows => rows.map(({ type, amount, time }) => ({ type, amount, time }));
    return {
        stock: data.stock,
        history: history(data.history),
        milkExpiry: data.milkExpiry ?? '',
        cookie: {
            qty: data.cookie?.qty ?? 0,
            history: history(data.cookie?.history ?? []),
            expiry: data.cookie?.expiry ?? ''
        }
    };
}
