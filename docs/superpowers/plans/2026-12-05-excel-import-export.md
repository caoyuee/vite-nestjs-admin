# Excel 导入导出实现计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 引入 exceljs,实现全部列表导出 + 用户模板下载/批量导入(全回滚),导出遵循数据权限。

**Architecture:** `@SkipResponse()` 装饰器跳过 JSON 包装;通用 ExcelService(列定义驱动导出/表头解析导入);各域导出复用列表 where 与数据权限;前端 exportExcel 工具 + 各页导出按钮 + 用户导入对话框。

**Tech Stack:** exceljs 4.x、NestJS FileInterceptor(memoryStorage)、Vue 3 + ProTable。

**设计文档:** `docs/superpowers/specs/2026-12-05-excel-import-export-design.md`

---

### Task 1: exceljs 依赖 + SkipResponse

**Files:**
- Modify: `backend_nestjs/package.json`(pnpm add)
- Create: `backend_nestjs/src/common/decorators/skip-response.decorator.ts`
- Modify: `backend_nestjs/src/common/interceptors/response.interceptor.ts`

- [ ] **Step 1: 安装依赖**(需 sandbox 放行,理由同依赖安装)

```bash
cd backend_nestjs && pnpm add exceljs
```

- [ ] **Step 2: 新建装饰器**

```ts
import { SetMetadata } from '@nestjs/common';

export const SKIP_RESPONSE_KEY = 'skip_response';

/**
 * 标记路由跳过统一 JSON 响应包装
 *
 * 用于文件流导出等接口:Handler 用 @Res() 直写响应,拦截器检测到本标记后放行。
 */
export const SkipResponse = () => SetMetadata(SKIP_RESPONSE_KEY, true);
```

- [ ] **Step 3: 拦截器支持跳过**

`ResponseInterceptor` 注入 Reflector,`intercept` 开头加:

```ts
  constructor(private readonly reflector: Reflector) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<ApiResponse<T>> {
    // 标记了 @SkipResponse() 的路由(文件流导出等)不做统一包装
    const skip = this.reflector.getAllAndOverride<boolean>(SKIP_RESPONSE_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (skip) {
      return next.handle() as Observable<ApiResponse<T>>;
    }
    // ...既有 pipe/map 逻辑不变
```

import 区补 `Reflector`、`SKIP_RESPONSE_KEY`(from '../decorators/skip-response.decorator')。app.module 中 `ResponseInterceptor` 以 APP_GUARD 式注册(`useClass`),Reflector 由 Nest 自动解析,无需改注册。

- [ ] **Step 4: 验证 + 提交**

```bash
cd backend_nestjs && pnpm check && pnpm test
git add backend_nestjs
git commit -m "feat(nestjs): 引入 exceljs 与 SkipResponse 装饰器"
```

---

### Task 2: ExcelService 通用导出/解析(TDD)

**Files:**
- Create: `backend_nestjs/src/common/services/excel.service.spec.ts`
- Create: `backend_nestjs/src/common/services/excel.service.ts`
- Modify: `backend_nestjs/src/common/data-scope.module.ts`(providers/exports 加 ExcelService;该模块已是全局,统一挂载公共服务)

- [ ] **Step 1: 失败测试**

```ts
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
        { header: '状态', key: 'status', formatter: (row) => (row.status ? '启用' : '禁用') },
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
    const ExcelJS = await import('exceljs');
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
});
```

- [ ] **Step 2: 运行确认失败** `pnpm test excel`

- [ ] **Step 3: 实现**

```ts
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

/** 导入解析后的数据行(rowNumber 为原始行号,含表头偏移,用于错误提示) */
export interface ParsedRow {
  rowNumber: number;
  values: Record<string, string | number | null>;
}

/** 单元格取值:富文本/公式对象取 text,其余原样 */
function normalizeCellValue(value: ExcelJS.CellValue): string | number | null {
  if (value === null || value === undefined) return null;
  if (typeof value === 'object') {
    if ('text' in value) return String((value as { text: unknown }).text ?? '');
    if (value instanceof Date) return value.toISOString();
    if ('richText' in value) {
      return (value as { richText: { text: string }[] }).richText
        .map((t) => t.text)
        .join('');
    }
    if ('result' in value) return normalizeCellValue((value as { result: ExcelJS.CellValue }).result);
    return String(value);
  }
  return value;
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
    await workbook.xlsx.load(buffer);
    const sheet = workbook.worksheets[0];
    if (!sheet) return [];

    const headers: string[] = [];
    sheet.getRow(1).eachCell((cell, colNumber) => {
      headers[colNumber] = String(cell.value ?? '').trim();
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
```

- [ ] **Step 4: 通过测试 + 提交**

```bash
cd backend_nestjs && pnpm test excel && pnpm check
git add backend_nestjs/src/common
git commit -m "feat(nestjs): Excel 通用导出与解析服务"
```

---

### Task 3: 用户导出/模板/导入(TDD)

**Files:**
- Modify: `backend_nestjs/src/modules/user/user.service.ts`、`user.controller.ts`、`user.service.spec.ts`

- [ ] **Step 1: 失败测试(spec 追加)**

prisma mock 工厂补 `$transaction: jest.fn().mockImplementation(async (ops) => ops)`;构造注入 excelService mock(`{ exportToBuffer: jest.fn(), readWorksheetRows: jest.fn() }`);追加用例:

```ts
  it('导入用户名表内重复时报错且不入库', async () => {
    excel.readWorksheetRows.mockResolvedValue([
      { rowNumber: 2, values: { '用户名*': 'tom', '姓名*': '汤姆', '部门ID*': 1, '初始密码': '123456' } },
      { rowNumber: 3, values: { '用户名*': 'tom', '姓名*': '重复', '部门ID*': 1, '初始密码': '123456' } },
    ]);
    prisma.user.findMany.mockResolvedValue([{ username: 'existing' }]);
    prisma.department.findMany.mockResolvedValue([{ id: 1 }]);

    await expect(service.importUsers({ buffer: Buffer.from('x') } as never)).rejects.toThrow(/第3行/);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('导入部门不存在时报错明细', async () => {
    excel.readWorksheetRows.mockResolvedValue([
      { rowNumber: 2, values: { '用户名*': 'tom', '姓名*': '汤姆', '部门ID*': 999 } },
    ]);
    prisma.user.findMany.mockResolvedValue([]);
    prisma.department.findMany.mockResolvedValue([]);

    await expect(service.importUsers({ buffer: Buffer.from('x') } as never)).rejects.toThrow(/部门不存在/);
  });

  it('导入成功走事务入库,密码缺省用默认值', async () => {
    excel.readWorksheetRows.mockResolvedValue([
      { rowNumber: 2, values: { '用户名*': 'tom', '姓名*': '汤姆', '部门ID*': 1 } },
    ]);
    prisma.user.findMany.mockResolvedValue([]);
    prisma.department.findMany.mockResolvedValue([{ id: 1 }]);
    prisma.role.findMany.mockResolvedValue([]);

    const result = await service.importUsers({ buffer: Buffer.from('x') } as never);

    expect(result.data.success).toBe(1);
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
  });

  it('导出复用数据权限过滤', async () => {
    dataScope.resolveScope.mockResolvedValue({ kind: 'filter', deptIds: [1], selfOnly: true, userId: 9 });
    dataScope.buildUserWhere.mockReturnValue({ OR: [{ departmentId: { in: [1] } }] });
    prisma.user.findMany.mockResolvedValue([]);
    prisma.department.findMany.mockResolvedValue([]);
    prisma.post.findMany.mockResolvedValue([]);
    prisma.role.findMany.mockResolvedValue([]);
    excel.exportToBuffer.mockResolvedValue(Buffer.from('xlsx'));

    const result = await service.exportUsers({ pageNum: 1, pageSize: 10 }, '9');

    expect(dataScope.resolveScope).toHaveBeenCalledWith('9');
    expect(prisma.user.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ OR: [{ departmentId: { in: [1] } }] }),
      }),
    );
    expect(result.buffer).toBeInstanceOf(Buffer);
  });
```

- [ ] **Step 2: 运行确认失败** `pnpm test user.service`

- [ ] **Step 3: user.service 实现**

注入 ExcelService(构造第 3 参);新增私有 `buildUserListWhere(query, userId)` 抽取 getUserList/exportUsers 共用的 where 构建(含数据权限);新增三个方法:

```ts
  /** 导出上限(防御性) */
  private static readonly EXPORT_MAX_ROWS = 100000;

  /**
   * 导出用户列表(遵循数据权限,不分页)
   */
  async exportUsers(query: UserListQueryDto, userId: string) {
    const where = await this.buildUserListWhere(query, userId);
    const users = await this.prisma.user.findMany({
      where,
      orderBy: { createTime: 'desc' },
      take: UserService.EXPORT_MAX_ROWS,
    });
    const [enriched, roleRows] = await Promise.all([
      this.appendDepartmentNames(users),
      this.prisma.role.findMany({ where: { deleteTime: null } }),
    ]);
    const roleNameMap = new Map(roleRows.map((r) => [r.id, r.name]));

    const columns: ExcelColumn<(typeof enriched)[number]>[] = [
      { header: 'ID', key: 'id', width: 8 },
      { header: '用户名', key: 'username', width: 16 },
      { header: '姓名', key: 'name', width: 12 },
      { header: '部门', key: 'departmentName', width: 16 },
      { header: '岗位', key: 'postName', width: 14 },
      { header: '手机', key: 'phone', width: 15 },
      { header: '邮箱', key: 'email', width: 22 },
      { header: '状态', key: 'status', formatter: (r) => (r.status ? '启用' : '禁用') },
      {
        header: '角色',
        key: 'roleNames',
        width: 20,
        formatter: (r) =>
          r.roles.map((id) => roleNameMap.get(Number(id)) ?? String(id)).join('、') || '',
      },
      {
        header: '创建时间',
        key: 'createTimeText',
        width: 20,
        formatter: (r) => (r.createTime ? dayjs(r.createTime as Date).format('YYYY-MM-DD HH:mm:ss') : ''),
      },
    ];
    const rows = enriched.map((u) => ({ ...u, roleNames: undefined, createTimeText: undefined }));
    const buffer = await this.excelService.exportToBuffer(columns, rows, '用户列表');
    return { buffer, filename: `用户列表_${dayjs().format('YYYYMMDD')}.xlsx` };
  }
```

(实施时按实际 enriched 行类型调整 rows 构造;dayjs 后端已有依赖,import dayjs。列定义中 formatter 直接从 r 取值,rows 直接传 enriched 即可——若 TS 对多余键报错则映射为精确字段。)

```ts
  /**
   * 下载用户导入模板(示例 sheet + 填写说明 sheet)
   */
  async getUserImportTemplate() {
    // 用 ExcelService.exportToBuffer 生成示例 sheet,再用 exceljs 追加"填写说明" sheet
    const exampleRows = [
      { '用户名*': 'zhangsan', '姓名*': '张三', '部门ID*': 1, '初始密码': '123456', '手机': '13800000000', '邮箱': 'zhangsan@example.com', '角色ID(多个逗号分隔)': '1,2' },
      { '用户名*': 'lisi', '姓名*': '李四', '部门ID*': 2, '初始密码': '', '手机': '', '邮箱': '', '角色ID(多个逗号分隔)': '' },
    ];
    const columns = Object.keys(exampleRows[0]).map((h) => ({ header: h, key: h, width: 22 }));
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('用户导入');
    sheet.columns = columns;
    exampleRows.forEach((r) => sheet.addRow(r));
    const tips = workbook.addWorksheet('填写说明');
    [
      '1. 标 * 为必填:用户名、姓名、部门ID',
      '2. 初始密码为空时使用系统默认密码 123456;非空时至少 6 位',
      '3. 部门ID / 角色ID 可在对应管理页面查看',
      '4. 用户名不能与现有用户或表内其他行重复',
      '5. 任一行校验失败将整体不入库,并提示全部错误行',
      '6. 单次最多导入 1000 行',
    ].forEach((t) => tips.addRow([t]));
    tips.getColumn(1).width = 60;
    const buffer = Buffer.from(await workbook.xlsx.writeBuffer());
    return { buffer, filename: `用户导入模板_${dayjs().format('YYYYMMDD')}.xlsx` };
  }

  /** 导入默认密码 */
  private static readonly IMPORT_DEFAULT_PASSWORD = '123456';

  /**
   * 批量导入用户(全回滚:任一行校验失败整体不入库)
   */
  async importUsers(file: { buffer: Buffer }) {
    if (!file?.buffer?.length) throw new BadRequestException('请上传文件');
    const parsed = await this.excelService.readWorksheetRows(file.buffer);
    if (parsed.length === 0) throw new BadRequestException('文件中没有数据');
    if (parsed.length > 1000) throw new BadRequestException('单次最多导入 1000 行');

    const errors: string[] = [];
    const seenUsernames = new Set<string>();
    const pending: { username: string; name: string; departmentId: number; password: string; phone: string | null; email: string | null; roleIds: number[] }[] = [];

    for (const r of parsed) {
      const v = r.values;
      const username = String(v['用户名*'] ?? '').trim();
      const name = String(v['姓名*'] ?? '').trim();
      const departmentId = Number(v['部门ID*']);
      const rawPassword = String(v['初始密码'] ?? '').trim();
      const phone = String(v['手机'] ?? '').trim() || null;
      const email = String(v['邮箱'] ?? '').trim() || null;
      const roleRaw = String(v['角色ID(多个逗号分隔)'] ?? '').trim();

      if (!username) { errors.push(`第${r.rowNumber}行:用户名不能为空`); continue; }
      if (!name) { errors.push(`第${r.rowNumber}行:姓名不能为空`); continue; }
      if (!Number.isInteger(departmentId) || departmentId <= 0) { errors.push(`第${r.rowNumber}行:部门ID无效`); continue; }
      if (rawPassword && rawPassword.length < 6) { errors.push(`第${r.rowNumber}行:初始密码至少 6 位`); continue; }
      if (seenUsernames.has(username)) { errors.push(`第${r.rowNumber}行:用户名 ${username} 在表内重复`); continue; }
      seenUsernames.add(username);
      const roleIds = roleRaw
        ? roleRaw.split(',').map((s) => Number(s.trim())).filter((n) => Number.isInteger(n) && n > 0)
        : [];
      pending.push({
        username, name, departmentId,
        password: rawPassword || UserService.IMPORT_DEFAULT_PASSWORD,
        phone, email, roleIds,
      });
    }

    // 库内唯一性(一次 in 查询)
    if (pending.length > 0) {
      const existing = await this.prisma.user.findMany({
        where: { username: { in: pending.map((p) => p.username) }, deleteTime: null },
        select: { username: true },
      });
      const existingSet = new Set(existing.map((u) => u.username));
      for (const p of pending) {
        if (existingSet.has(p.username)) errors.push(`用户名 ${p.username} 已存在`);
      }
    }
    // 部门存在性
    const deptIds = Array.from(new Set(pending.map((p) => p.departmentId)));
    const depts = deptIds.length
      ? await this.prisma.department.findMany({ where: { id: { in: deptIds }, deleteTime: null }, select: { id: true } })
      : [];
    const deptSet = new Set(depts.map((d) => d.id));
    for (const p of pending) {
      if (!deptSet.has(p.departmentId)) errors.push(`用户名 ${p.username}:部门不存在`);
    }
    // 角色存在性
    const allRoleIds = Array.from(new Set(pending.flatMap((p) => p.roleIds)));
    const roles = allRoleIds.length
      ? await this.prisma.role.findMany({ where: { id: { in: allRoleIds }, deleteTime: null }, select: { id: true } })
      : [];
    const roleSet = new Set(roles.map((r) => r.id));
    for (const p of pending) {
      for (const rid of p.roleIds) {
        if (!roleSet.has(rid)) errors.push(`用户名 ${p.username}:角色ID ${rid} 不存在`);
      }
    }

    if (errors.length > 0) {
      throw new BadRequestException(`导入失败,共 ${errors.length} 处错误:\n${errors.join('\n')}`);
    }

    // 全部通过才入库(事务)
    const saltRounds = process.env.BCRYPT_SALT ? parseInt(process.env.BCRYPT_SALT) : 10;
    const passwordHashByPwd = new Map<string, string>();
    await this.prisma.$transaction(
      pending.map((p) => {
        let hash = passwordHashByPwd.get(p.password);
        if (!hash) {
          hash = bcrypt.hashSync(p.password, saltRounds);
          passwordHashByPwd.set(p.password, hash);
        }
        return this.prisma.user.create({
          data: {
            name: p.name,
            username: p.username,
            departmentId: p.departmentId,
            status: true,
            phone: p.phone,
            email: p.email,
            password: hash,
            roles: p.roleIds.length ? toCsvArray(p.roleIds) : '',
          },
        });
      }),
    );
    return { code: 200, message: `成功导入 ${pending.length} 条`, data: { success: pending.length } };
  }
```

(说明:`$transaction` 接收 prisma promise 数组;create 用逐条 create 以匹配既有风格。)

- [ ] **Step 4: user.controller 路由**

import 区补 `Post`(已有)、`Res`(@nestjs/common)、`FileInterceptor`(@nestjs/platform-express)、`UploadedFile`、`UseInterceptors`、`SkipResponse`、`memoryStorage`(from 'multer')、`Response`(express 类型)、`ExcelColumn` 不需要。三个路由:

```ts
  /**
   * 导出用户列表(遵循数据权限)
   */
  @Post('export')
  @OperationLog('用户管理')
  @ApiOperation({ summary: '导出用户列表' })
  @SkipResponse()
  async exportUsers(
    @Body() query: UserListQueryDto,
    @CurrentUser() user: JwtPayload,
    @Res() res: Response,
  ) {
    const { buffer, filename } = await this.userService.exportUsers(query, user.sub);
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="users.xlsx"; filename*=UTF-8''${encodeURIComponent(filename)}`,
    );
    res.end(buffer);
  }

  /**
   * 下载用户导入模板
   */
  @Post('import-template')
  @ApiOperation({ summary: '下载用户导入模板' })
  @SkipResponse()
  async getImportTemplate(@Res() res: Response) {
    const { buffer, filename } = await this.userService.getUserImportTemplate();
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="user-template.xlsx"; filename*=UTF-8''${encodeURIComponent(filename)}`,
    );
    res.end(buffer);
  }

  /**
   * 批量导入用户(全回滚)
   */
  @Post('import')
  @OperationLog('用户管理')
  @ApiOperation({ summary: '批量导入用户' })
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: 5 * 1024 * 1024 },
      fileFilter: (_req, file, cb) => {
        if (!file.originalname.toLowerCase().endsWith('.xlsx')) {
          cb(new BadRequestException('仅支持 .xlsx 文件'), false);
          return;
        }
        cb(null, true);
      },
    }),
  )
  async importUsers(@UploadedFile() file: Express.Multer.File) {
    return this.userService.importUsers(file);
  }
```

注意:以上三个路由必须放在 `@Get(':id')` / `@Put(':id')` 类动态路由之前(Nest 路由匹配顺序),user.controller 当前结构以 `@Get()` 列表在前,追加位置放在列表路由之后、详情类 `:id` 路由之前。user.controller 若未导入 `Post/BadRequestException` 则补。

- [ ] **Step 5: 测试 + 检查 + 提交**

```bash
cd backend_nestjs && pnpm test user.service && pnpm check
git add backend_nestjs/src/modules/user
git commit -m "feat(nestjs): 用户导出、导入模板与批量导入"
```

---

### Task 4: 角色/日志/公告/文件导出

**Files:**
- Modify: `role/role.service.ts`+`role.controller.ts`;`log/log.service.ts`+`log.controller.ts`;`notice/notice.service.ts`+`notice.controller.ts`;`upload/upload-file.service.ts`+`file.controller.ts`(各 service 需注入 ExcelService 与 TokenStore 无关;log/notice/upload 需注 DataScopeService 已有)

统一模式(每域):service 加 `exportXxx(query[, userId])` → 复用列表 where(+scope)→ `findMany` 不分页 take 10 万 → ExcelService.exportToBuffer → 返回 `{ buffer, filename }`;controller 加 `@Post('export') + @SkipResponse() + @OperationLog(域名) + @Res()` 直写(同 Task 3 user 版式,文件名与路由参数替换)。

各域列定义:

- 角色导出 `POST /api/system/roles/export`(role.controller,无需 userId):ID/角色标识(role)/名称(name)/描述/状态(启用|禁用)/数据权限(1-5 → DATA_SCOPE_LABELS 中文,customDept 非空附部门ID)/创建时间。service 需注入 ExcelService;customDept 列 formatter 内 parseCsvArray。
- 登录日志导出 `POST /api/system/logs/login/export`(带 userId,scope 走 buildLoginLogWhere):用户名/IP/浏览器/操作系统/状态(成功|失败)/信息/时间(createTime → dayjs)。
- 操作日志导出 `POST /api/system/logs/operation/export`(带 userId,buildOwnerWhere 'userId'):用户名/模块/方法/URL/状态(成功|失败)/耗时(ms)/IP/时间。
- 公告导出 `POST /api/system/notices/export`(带 userId,buildOwnerWhere 'publisherId'):ID/标题/类型/置顶(是|否)/状态(0草稿|1已发布|2下线,以现有 status 枚举为准,实施时以 notice.service 现有注释为准)/发布人/发布时间/浏览量。
- 文件记录导出 `POST /api/system/files/export`(带 userId,buildOwnerWhere 'uploaderId'):ID/文件名(originalName)/分类/大小(格式化 KB/MB)/上传人(uploaderName)/上传时间。

每个方法的最小单测(既有 spec 追加):mock findMany 返回一行,断言 excel.exportToBuffer 被调用且 prisma findMany 的 where 含 scope 片段(带 scope 的域)。

- [ ] **验证** `pnpm test && pnpm check` → 提交 `feat(nestjs): 角色日志公告文件列表导出`

---

### Task 5: 前端

**Files:**
- Create: `fronted_vite/src/utils/export-excel.ts`、`fronted_vite/src/views/system/userManage/components/ImportDialog.vue`
- Modify: `fronted_vite/src/api/modules/system.ts`、6 个列表页(userManage/roleManage/noticeManage/fileManage/loginLog/operLog 的 index.vue)

- [ ] **Step 1: 下载工具**

```ts
import http from "@/api";

/**
 * 通用 Excel 导出:POST 下载 blob 并触发浏览器保存
 */
export async function exportExcel(filename: string, url: string, params?: object) {
  const data = await http.download(url, params);
  const blob = new Blob([data], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
  });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = filename;
  link.click();
  URL.revokeObjectURL(link.href);
}
```

- [ ] **Step 2: api/modules/system.ts 加函数**(import 补 `http.download` 已有)

```ts
//导出用户列表
export const exportUsers = (params?: object) => http.download(PORT1 + `/users/export`, params ?? {});
//下载用户导入模板
export const getUserImportTemplate = () => http.download(PORT1 + `/users/import-template`);
//批量导入用户
export const importUsers = (formData: FormData) =>
  http.post<{ success: number }>(PORT1 + `/users/import`, formData);
//导出角色列表
export const exportRoles = (params?: object) => http.download(PORT1 + `/roles/export`, params ?? {});
//导出登录日志
export const exportLoginLogs = (params?: object) => http.download(PORT1 + `/logs/login/export`, params ?? {});
//导出操作日志
export const exportOperationLogs = (params?: object) => http.download(PORT1 + `/logs/operation/export`, params ?? {});
//导出公告列表
export const exportNotices = (params?: object) => http.download(PORT1 + `/notices/export`, params ?? {});
//导出文件记录
export const exportFiles = (params?: object) => http.download(PORT1 + `/files/export`, params ?? {});
```

(http.download 返回 BlobPart;若既有 ResultData 泛型不匹配,以实际 http 封装为准调整类型断言。)

- [ ] **Step 3: 各列表页加导出按钮**

模式(6 页相同,替换 filename/url/params 来源;ProTable 暴露 `searchParam` 时携带 `proTable.value?.searchParam` 作为筛选,以实际 ProTable interface 为准):

```vue
<el-button type="warning" :icon="Download" @click="handleExport">导出</el-button>
```

```ts
import { Download } from "@element-plus/icons-vue";
import { exportExcel } from "@/utils/export-excel";
const handleExport = () =>
  exportExcel(`用户列表_${new Date().toISOString().slice(0, 10).replaceAll("-", "")}.xlsx`, PORT1 + `/users/export`, proTable.value?.searchParam);
```

(6 页分别:users/roles/logs/login/logs/operation/notices/files;已有 tableHeader 插槽的直接追加按钮,没有的补 `<template #tableHeader>`。)

- [ ] **Step 4: ImportDialog.vue(用户管理)**

```vue
<template>
  <el-dialog v-model="visible" title="批量导入用户" width="520px" :close-on-click-modal="false">
    <el-alert type="info" :closable="false" class="mb10"
      title="仅支持 .xlsx;必填:用户名/姓名/部门ID;任一行失败整体不入库" />
    <el-upload drag :auto-upload="false" :limit="1" accept=".xlsx"
      :on-change="handleFileChange" :on-remove="() => (file = null)" ref="uploadRef">
      <el-icon class="el-icon--upload"><UploadFilled /></el-icon>
      <div class="el-upload__text">拖拽文件到此处,或<em>点击选择</em></div>
    </el-upload>
    <el-button link type="primary" @click="handleDownloadTemplate">下载导入模板</el-button>
    <template #footer>
      <el-button @click="visible = false">取消</el-button>
      <el-button type="primary" :loading="loading" :disabled="!file" @click="handleImport">导入</el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts" name="ImportDialog">
import { ref } from "vue";
import { ElMessage, type UploadFile, type UploadInstance, type UploadUserFile } from "element-plus";
import { UploadFilled } from "@element-plus/icons-vue";
import { getUserImportTemplate, importUsers } from "@/api/modules/system";
import { exportExcel } from "@/utils/export-excel";

const emit = defineEmits<{ done: [] }>();
const visible = ref(false);
const loading = ref(false);
const file = ref<UploadFile | null>(null);
const uploadRef = ref<UploadInstance>();
const fileList = ref<UploadUserFile[]>([]);

const acceptParams = () => {
  file.value = null;
  fileList.value = [];
  uploadRef.value?.clearFiles();
  visible.value = true;
};

const handleFileChange = (uploadFile: UploadFile) => (file.value = uploadFile);

const handleDownloadTemplate = () =>
  exportExcel(`用户导入模板_${new Date().toISOString().slice(0, 10).replaceAll("-", "")}.xlsx`, "/api/system/users/import-template");

const handleImport = async () => {
  if (!file.value?.raw) return;
  const formData = new FormData();
  formData.append("file", file.value.raw);
  loading.value = true;
  try {
    const result = await importUsers(formData);
    ElMessage.success(result.message || "导入成功");
    visible.value = false;
    emit("done");
  } finally {
    loading.value = false;
  }
};

defineExpose({ acceptParams });
</script>

<style scoped>
.mb10 { margin-bottom: 10px; }
</style>
```

userManage/index.vue:tableHeader 加「导入」按钮 + `<ImportDialog ref="importRef" @done="proTable?.getTableList" />`,openImport 调 `importRef.value?.acceptParams()`。失败提示依赖 http 封装的统一错误 message(后端 400 message 携带错误明细,确认 axios 拦截器展示 message——已确认 getResponseMessage 逻辑存在)。

- [ ] **Step 5: 前端检查 + 提交**

```bash
cd fronted_vite && pnpm check
git add fronted_vite
git commit -m "feat(frontend): 列表导出按钮与用户批量导入"
```

---

### Task 6: 全量验证与文档

- [ ] 后端 `pnpm check` / `pnpm build` / `pnpm test`;前端 `pnpm check` / `pnpm build`
- [ ] README「已实现功能」补一条 Excel 说明
- [ ] `git commit -m "docs: Excel 导入导出功能说明"`
- [ ] 人工联调项:真实 xlsx 上传下载、中文文件名、错误明细、导入后刷新
