import { NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../common/services/prisma.service';
import { TaskService } from './task.service';

const createPrisma = () => ({
  cronTask: {
    findMany: jest.fn(),
    count: jest.fn(),
    findFirst: jest.fn(),
    updateMany: jest.fn(),
  },
  cronLog: {
    findMany: jest.fn(),
    count: jest.fn(),
    create: jest.fn(),
    deleteMany: jest.fn(),
  },
});

describe('TaskService', () => {
  let prisma: ReturnType<typeof createPrisma>;
  let service: TaskService;

  beforeEach(() => {
    prisma = createPrisma();
    service = new TaskService(prisma as unknown as PrismaService);
  });

  it('returns paginated tasks filtered by status', async () => {
    prisma.cronTask.findMany.mockResolvedValue([
      {
        id: 1,
        taskKey: 'clean_operation_log',
        taskName: '清理操作日志',
        status: 1,
      },
    ]);
    prisma.cronTask.count.mockResolvedValue(1);

    const result = await service.getTaskList({
      pageNum: 1,
      pageSize: 10,
      status: 1,
    });

    expect(result.data.total).toBe(1);
    expect(prisma.cronTask.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ deleteTime: null, status: 1 }),
      }),
    );
  });

  it('throws NotFoundException when toggling a missing task', async () => {
    prisma.cronTask.findFirst.mockResolvedValue(null);

    await expect(service.toggleTask(99, 0)).rejects.toThrow(NotFoundException);
  });

  it('updates task status when toggling', async () => {
    prisma.cronTask.findFirst.mockResolvedValueOnce({
      id: 1,
      taskKey: 'clean_operation_log',
      taskName: '清理操作日志',
      status: 1,
    });
    prisma.cronTask.updateMany.mockResolvedValue({ count: 1 });

    const result = await service.toggleTask(1, 0);

    expect(result.code).toBe(200);
    expect(prisma.cronTask.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 1, deleteTime: null },
        data: expect.objectContaining({ status: 0 }),
      }),
    );
  });

  it('returns paginated task logs filtered by taskKey', async () => {
    prisma.cronLog.findMany.mockResolvedValue([
      {
        id: 1,
        taskKey: 'clean_operation_log',
        taskName: '清理操作日志',
        status: 1,
      },
    ]);
    prisma.cronLog.count.mockResolvedValue(1);

    const result = await service.getTaskLogs({
      pageNum: 1,
      pageSize: 10,
      taskKey: 'clean_operation_log',
    });

    expect(result.data.total).toBe(1);
    expect(prisma.cronLog.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ taskKey: 'clean_operation_log' }),
      }),
    );
  });

  it('clears task logs for a taskKey', async () => {
    prisma.cronLog.deleteMany.mockResolvedValue({ count: 5 });

    const result = await service.clearTaskLogs('clean_operation_log');

    expect(result.code).toBe(200);
    expect(prisma.cronLog.deleteMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { taskKey: 'clean_operation_log' } }),
    );
  });

  it('records a task log', async () => {
    prisma.cronLog.create.mockResolvedValue({ id: 1 });

    await service.recordLog({
      taskKey: 'clean_operation_log',
      taskName: '清理操作日志',
      startTime: new Date(),
      endTime: new Date(),
      duration: 100,
      status: 1,
      message: 'ok',
    });

    expect(prisma.cronLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          taskKey: 'clean_operation_log',
          status: 1,
        }),
      }),
    );
  });
});
