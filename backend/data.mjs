// 与 milkData_v3 兼容。只接受应用自己能生成的数据。
export function validData(value) {
    return Array.isArray(value?.stock) && value.stock.length <= 10000 &&
        value.stock.every(item => item === '🥛') &&
        Array.isArray(value.history) && value.history.length <= 50 &&
        value.history.every(row => row && ['add', 'drink'].includes(row.type) &&
            Number.isInteger(row.amount) && row.amount > 0 && row.amount <= 99 &&
            typeof row.time === 'string' && row.time.length > 0 && row.time.length <= 100);
}
