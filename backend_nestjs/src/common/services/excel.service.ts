/**
 * @file excel.service.ts
 * @description Excel 通用服务 - 列定义驱动的导出与表头驱动的解析
 */

import { Injectable } from '@nestjs/common';
import ExcelJS from 'exceljs';

/** 导出列定义 */
export interface ExcelColumn<T extends Record<string, unknown>> {
  /** 表头(中文) */
  header: string;
  /** 数据键名 */
  key: string;
  /** 列宽(默认 15) */
  width?: number;
  /** 单元格格式化(状态转中文/时间格式化等) */
  formatter?: (row: T) => string | number | null;
}

/** 导入解析后的数据行(rowNumber 为原始行号,用于错误提示) */
export interface ParsedRow {
  rowNumber: number;
  values: Record<string, string | number | null>;
}

/** 单元格取值:富文本/公式对象取 text,其余原样 */
function normalizeCellValue(value: ExcelJS.CellValue): string | number | null {
  if (value === null || value === undefined) return null;
  if (typeof value === 'object') {
    if ('text' in value) return (value as { text?: string }).text ?? '';
    if (value instanceof Date) return value.toISOString();
    if ('richText' in value) {
      return (value as { richText: { text: string }[] }).richText
        .map((t) => t.text)
        .join('');
    }
    if ('result' in value) {
      return normalizeCellValue((value as { result: ExcelJS.CellValue }).result);
    }
    // 未识别的对象类型(如错误单元格)不参与字符串化,按空处理
    return null;
  }
  return typeof value === 'boolean' ? String(value) : value;
}

@Injectable()
export class ExcelService {
  /**
   * 按列定义导出为 xlsx Buffer
   */
  async exportToBuffer<T extends Record<string, unknown>>(
    columns: ExcelColumn<T>[],
    rows: T[],
    sheetName = 'Sheet1',
  ): Promise<Buffer> {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet(sheetName);
    sheet.columns = columns.map((c) => ({
      header: c.header,
      key: c.key,
      width: c.width ?? 15,
    }));
    for (const row of rows) {
      const record: Record<string, string | number | null> = {};
      for (const c of columns) {
        record[c.key] = c.formatter
          ? c.formatter(row)
          : ((row[c.key] as string | number | null | undefined) ?? null);
      }
      sheet.addRow(record);
    }
    return Buffer.from(await workbook.xlsx.writeBuffer());
  }

  /**
   * 解析首个 worksheet:首行作表头,跳过全空行,保留原始行号
   */
  async readWorksheetRows(buffer: Buffer): Promise<ParsedRow[]> {
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(buffer as unknown as ExcelJS.Buffer);
    const sheet = workbook.worksheets[0];
    if (!sheet) return [];

    const headers: string[] = [];
    sheet.getRow(1).eachCell((cell, colNumber) => {
      const normalized = normalizeCellValue(cell.value);
      headers[colNumber] = normalized === null ? '' : String(normalized).trim();
    });

    const rows: ParsedRow[] = [];
    sheet.eachRow((row, rowNumber) => {
      if (rowNumber === 1) return;
      const values: Record<string, string | number | null> = {};
      let hasValue = false;
      headers.forEach((header, colNumber) => {
        if (!header) return;
        const normalized = normalizeCellValue(row.getCell(colNumber).value);
        values[header] = normalized;
        if (normalized !== null && normalized !== '') hasValue = true;
      });
      if (hasValue) rows.push({ rowNumber, values });
    });
    return rows;
  }
}
