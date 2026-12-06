import ExcelJS from 'exceljs';
import { ExcelService } from './excel.service';

describe('ExcelService', () => {
  let service: ExcelService;

  beforeEach(() => {
    service = new ExcelService();
  });

  it('exportToBuffer 生成可回读的 xlsx', async () => {
    const buffer = await service.exportToBuffer(
      [
        { header: '用户名', key: 'username', width: 20 },
        {
          header: '状态',
          key: 'status',
          formatter: (row) => (row.status ? '启用' : '禁用'),
        },
      ],
      [
        { username: 'tom', status: true },
        { username: 'jerry', status: false },
      ],
      '用户列表',
    );

    const rows = await service.readWorksheetRows(buffer);
    expect(rows).toHaveLength(2);
    expect(rows[0].values['用户名']).toBe('tom');
    expect(rows[0].values['状态']).toBe('启用');
    expect(rows[1].values['状态']).toBe('禁用');
  });

  it('readWorksheetRows 跳过空行并保留原始行号', async () => {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Sheet1');
    sheet.addRow(['用户名', '姓名']);
    sheet.addRow(['tom', '汤姆']);
    sheet.addRow([null, null]);
    sheet.addRow(['jerry', '杰瑞']);
    const buffer = Buffer.from(await workbook.xlsx.writeBuffer());

    const rows = await service.readWorksheetRows(buffer);

    expect(rows.map((r) => r.rowNumber)).toEqual([2, 4]);
    expect(rows[1].values['姓名']).toBe('杰瑞');
  });

  it('空列表导出仅含表头', async () => {
    const buffer = await service.exportToBuffer(
      [{ header: 'ID', key: 'id' }],
      [],
      '空表',
    );
    const rows = await service.readWorksheetRows(buffer);
    expect(rows).toHaveLength(0);
  });
});
