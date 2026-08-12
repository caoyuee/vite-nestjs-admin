/**
 * @file prisma-array.util.ts
 * @description Prisma 字符串数组列（simple-array）转换工具
 *
 * 背景：原 TypeORM @Column('simple-array') 将数组以逗号分隔存为 TEXT，
 * Prisma 中建模为 String，需要在此双向转换，对外接口仍返回数组。
 */

/**
 * 解析数据库中的逗号分隔字符串为数组，过滤空项
 * @param value 数据库存储值，如 '1,2,3'
 * @returns 字符串数组
 */
export function parseCsvArray(value: string | null | undefined): string[] {
  if (!value) return [];
  return value
    .split(',')
    .map((item) => item.trim())
    .filter((item) => item !== '');
}

/**
 * 将数组序列化为逗号分隔字符串
 * @param items 任意可转字符串的数组
 * @returns 数据库存储值，如 '1,2,3'
 */
export function toCsvArray(items: Array<string | number>): string {
  return items.map((item) => String(item)).join(',');
}
