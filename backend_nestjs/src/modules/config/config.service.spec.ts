import { BadRequestException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../common/services/prisma.service';
import { SystemConfigService } from './config.service';

const createPrisma = () => ({
  config: {
    findMany: jest.fn(),
    count: jest.fn(),
    findFirst: jest.fn(),
    create: jest.fn(),
    updateMany: jest.fn(),
  },
});

describe('SystemConfigService', () => {
  let prisma: ReturnType<typeof createPrisma>;
  let service: SystemConfigService;

  beforeEach(() => {
    prisma = createPrisma();
    service = new SystemConfigService(prisma as unknown as PrismaService);
  });

  it('returns paginated configs filtered by name and type', async () => {
    prisma.config.findMany.mockResolvedValue([
      { id: 1, name: '系统名称', configKey: 'sys_name', configType: 'string' },
    ]);
    prisma.config.count.mockResolvedValue(1);

    const result = await service.getConfigList({
      pageNum: 1,
      pageSize: 10,
      name: '系统',
      configType: 'string',
    });

    expect(result.data.total).toBe(1);
    expect(prisma.config.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          deleteTime: null,
          name: { contains: '系统' },
          configType: 'string',
        }),
      }),
    );
  });

  it('throws NotFoundException when config does not exist', async () => {
    prisma.config.findFirst.mockResolvedValue(null);

    await expect(service.getConfigDetail(99)).rejects.toThrow(
      NotFoundException,
    );
  });

  it('rejects creating a config with duplicate key', async () => {
    prisma.config.findFirst.mockResolvedValueOnce({
      id: 2,
      configKey: 'sys_name',
    });

    await expect(
      service.createConfig({
        name: '系统名称',
        configKey: 'sys_name',
        configValue: 'x',
      }),
    ).rejects.toThrow(BadRequestException);
    expect(prisma.config.create).not.toHaveBeenCalled();
  });

  it('rejects recreating a soft-deleted key', async () => {
    prisma.config.findFirst.mockResolvedValueOnce({
      id: 9,
      configKey: 'sys_name',
      deleteTime: new Date(),
    });

    await expect(
      service.createConfig({
        name: '系统名称',
        configKey: 'sys_name',
        configValue: 'x',
      }),
    ).rejects.toThrow(BadRequestException);
    expect(prisma.config.create).not.toHaveBeenCalled();
  });

  it('rejects creating a number-type config with non-numeric value', async () => {
    prisma.config.findFirst.mockResolvedValueOnce(null);

    await expect(
      service.createConfig({
        name: '超时',
        configKey: 'timeout',
        configValue: 'abc',
        configType: 'number',
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('creates a config when key is unique and value matches type', async () => {
    prisma.config.findFirst.mockResolvedValueOnce(null);
    prisma.config.create.mockResolvedValue({ id: 1 });

    await service.createConfig({
      name: '系统名称',
      configKey: 'sys_name',
      configValue: '后台管理系统',
      configType: 'string',
    });

    expect(prisma.config.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          configKey: 'sys_name',
          configType: 'string',
          status: 1,
        }),
      }),
    );
  });

  it('rejects deleting a builtin config', async () => {
    prisma.config.findFirst.mockResolvedValueOnce({
      id: 1,
      name: '内置配置',
      isBuiltin: true,
    });

    await expect(service.deleteConfig(1)).rejects.toThrow(BadRequestException);
    expect(prisma.config.updateMany).not.toHaveBeenCalled();
  });

  it('soft-deletes a non-builtin config', async () => {
    prisma.config.findFirst.mockResolvedValueOnce({
      id: 1,
      name: '自定义配置',
      isBuiltin: false,
    });
    prisma.config.updateMany.mockResolvedValue({ count: 1 });

    const result = await service.deleteConfig(1);

    expect(result.code).toBe(200);
    expect(prisma.config.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 1, deleteTime: null },
        data: expect.objectContaining({ deleteTime: expect.any(Date) }),
      }),
    );
  });

  it('reads a string value via getValue', async () => {
    prisma.config.findFirst.mockResolvedValueOnce({
      id: 1,
      configKey: 'sys_name',
      configValue: '后台管理系统',
      configType: 'string',
      status: 1,
    });

    const value = await service.getValue('sys_name');
    expect(value).toBe('后台管理系统');
  });

  it('reads a number value via getValue', async () => {
    prisma.config.findFirst.mockResolvedValueOnce({
      id: 1,
      configKey: 'timeout',
      configValue: '30',
      configType: 'number',
      status: 1,
    });

    const value = await service.getValue('timeout');
    expect(value).toBe(30);
  });

  it('reads a boolean value via getValue', async () => {
    prisma.config.findFirst.mockResolvedValueOnce({
      id: 1,
      configKey: 'debug',
      configValue: 'true',
      configType: 'boolean',
      status: 1,
    });

    const value = await service.getValue('debug');
    expect(value).toBe(true);
  });

  it('reads a json value via getValue', async () => {
    prisma.config.findFirst.mockResolvedValueOnce({
      id: 1,
      configKey: 'theme',
      configValue: '{"color":"#fff"}',
      configType: 'json',
      status: 1,
    });

    const value = await service.getValue('theme');
    expect(value).toEqual({ color: '#fff' });
  });

  it('returns null for disabled or deleted config', async () => {
    prisma.config.findFirst.mockResolvedValueOnce(null);

    const value = await service.getValue('missing');
    expect(value).toBeNull();
  });

  it('rejects editing builtin configKey', async () => {
    prisma.config.findFirst.mockResolvedValueOnce({
      id: 1,
      configKey: 'sys_name',
      isBuiltin: true,
    });

    await expect(
      service.updateConfig(1, { configKey: 'new_key' }),
    ).rejects.toThrow(BadRequestException);
    expect(prisma.config.findFirst).toHaveBeenCalledTimes(1);
  });

  it('validates value against existing type when only value changes', async () => {
    prisma.config.findFirst.mockResolvedValueOnce({
      id: 1,
      name: '超时',
      configKey: 'timeout',
      configValue: '30',
      configType: 'number',
      isBuiltin: false,
    });

    await expect(
      service.updateConfig(1, { configValue: 'abc' }),
    ).rejects.toThrow(BadRequestException);
  });

  it('validates value when only type changes', async () => {
    prisma.config.findFirst.mockResolvedValueOnce({
      id: 1,
      name: '调试',
      configKey: 'debug',
      configValue: 'abc',
      configType: 'string',
      isBuiltin: false,
    });

    await expect(
      service.updateConfig(1, { configType: 'number' }),
    ).rejects.toThrow(BadRequestException);
  });
});
