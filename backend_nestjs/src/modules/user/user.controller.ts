/**
 * @file user.controller.ts
 * @description 用户控制器 - 处理用户管理相关的 HTTP 请求
 *
 * 控制器职责说明：
 * - 获取用户信息
 * - 创建用户
 * - 编辑用户
 * - 删除用户
 * - 用户列表查询
 * - 重置密码
 *
 * 类比前端：
 * - 类似于 Vue Router 的路由配置
 * - 每个 @Get/@Post/@Put/@Delete 装饰器对应一个路由
 */

import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  Res,
  UseGuards,
  UseInterceptors,
  UploadedFile,
  BadRequestException,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import type { Response } from 'express';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { UserService } from './user.service';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { UserListQueryDto } from './dto/user-list-query.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { RequirePermission } from '../../common/decorators/require-permission.decorator';
import { RequireMenu } from '../../common/decorators/require-menu.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { OperationLog } from '../../common/decorators/operation-log.decorator';
import { SkipResponse } from '../../common/decorators/skip-response.decorator';
import type { JwtPayload } from '../../common/interfaces/response.interface';

/**
 * 用户控制器
 *
 * @class SystemUsersController
 * @description 处理用户管理相关请求，按统一接口契约暴露 `/api/system/users` 接口。
 */
@ApiTags('用户')
@Controller('api/system/users')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
export class SystemUsersController {
  /**
   * 构造函数
   *
   * @param userService - 用户业务服务
   */
  constructor(private readonly userService: UserService) {}

  /**
   * 获取当前登录用户信息
   */
  @Get('me')
  @ApiOperation({ summary: '获取当前用户信息' })
  async getCurrentUserInfo(@CurrentUser() user: JwtPayload) {
    return this.userService.getUserInfo(user.sub);
  }

  /**
   * 获取用户列表
   */
  @RequireMenu('userManage')
  @Get()
  @ApiOperation({ summary: '获取用户列表' })
  async getUserList(
    @Query() query: UserListQueryDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.userService.getUserList(query, user.sub);
  }

  /**
   * 导出用户列表(遵循数据权限)
   */
  @RequirePermission('system:user:export')
  @Post('export')
  @OperationLog('用户管理')
  @ApiOperation({ summary: '导出用户列表' })
  @SkipResponse()
  async exportUsers(
    @Body() query: UserListQueryDto,
    @CurrentUser() user: JwtPayload,
    @Res() res: Response,
  ) {
    const { buffer, filename } = await this.userService.exportUsers(
      query,
      user.sub,
    );
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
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
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="user-template.xlsx"; filename*=UTF-8''${encodeURIComponent(filename)}`,
    );
    res.end(buffer);
  }

  /**
   * 批量导入用户(全回滚:任一行校验失败整体不入库)
   */
  @RequirePermission('system:user:import')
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

  /**
   * 更新当前登录用户资料（个人中心）
   *
   * 注意：必须声明在 @Put(':id') 之前，避免路由 'me' 被 ':id' 捕获。
   */
  @Put('me')
  @OperationLog('个人中心')
  @ApiOperation({ summary: '更新当前用户资料' })
  async updateProfile(
    @CurrentUser() user: JwtPayload,
    @Body() updateProfileDto: UpdateProfileDto,
  ) {
    return this.userService.updateProfile(user.sub, updateProfileDto);
  }

  /**
   * 创建用户
   */
  @RequirePermission('system:user:add')
  @Post()
  @OperationLog('用户管理')
  @ApiOperation({ summary: '创建用户' })
  async createUser(@Body() createUserDto: CreateUserDto) {
    return this.userService.createUser(createUserDto);
  }

  /**
   * 编辑用户
   */
  @RequirePermission('system:user:edit')
  @Put(':id')
  @OperationLog('用户管理')
  @ApiOperation({ summary: '编辑用户' })
  async updateUser(
    @Param('id') id: string,
    @Body() updateUserDto: Omit<UpdateUserDto, 'id'>,
  ) {
    return this.userService.updateUser({ ...updateUserDto, id });
  }

  /**
   * 删除用户
   */
  @RequirePermission('system:user:delete')
  @Delete(':id')
  @OperationLog('用户管理')
  @ApiOperation({ summary: '删除用户' })
  async deleteUser(@Param('id') id: string) {
    return this.userService.deleteUser(id);
  }

  /**
   * 当前用户重置密码
   */
  @Put('me/reset-password')
  @OperationLog('个人中心')
  @ApiOperation({ summary: '当前用户重置密码' })
  async resetPassword(
    @CurrentUser() user: JwtPayload,
    @Body() resetPasswordDto: ResetPasswordDto,
  ) {
    return this.userService.resetPassword(user.sub, resetPasswordDto);
  }
}
