/**
 * @file department.controller.ts
 * @description 部门控制器
 */

import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { RequirePermission } from '../../common/decorators/require-permission.decorator';
import { RequireMenu } from '../../common/decorators/require-menu.decorator';
import { OperationLog } from '../../common/decorators/operation-log.decorator';
import { CreateDepartmentDto } from './dto/create-department.dto';
import { DepartmentListQueryDto } from './dto/department-list-query.dto';
import { UpdateDepartmentDto } from './dto/update-department.dto';
import { DepartmentService } from './department.service';

/**
 * 部门控制器
 */
@ApiTags('部门')
@Controller('api/system/departments')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
export class DepartmentController {
  constructor(private readonly departmentService: DepartmentService) {}

  @RequireMenu('departmentManage')
  @Get()
  @ApiOperation({ summary: '获取部门列表' })
  getDepartmentList(@Query() query: DepartmentListQueryDto) {
    return this.departmentService.getDepartmentList(query);
  }

  @Get(':id')
  @ApiOperation({ summary: '获取部门详情' })
  getDepartmentDetail(@Param('id') id: string) {
    return this.departmentService.getDepartmentDetail(Number(id));
  }

  @RequirePermission('system:dept:add')
  @Post()
  @OperationLog('部门管理')
  @ApiOperation({ summary: '创建部门' })
  createDepartment(@Body() createDepartmentDto: CreateDepartmentDto) {
    return this.departmentService.createDepartment(createDepartmentDto);
  }

  @RequirePermission('system:dept:edit')
  @Put(':id')
  @OperationLog('部门管理')
  @ApiOperation({ summary: '编辑部门' })
  updateDepartment(
    @Param('id') id: string,
    @Body() updateDepartmentDto: UpdateDepartmentDto,
  ) {
    return this.departmentService.updateDepartment(
      Number(id),
      updateDepartmentDto,
    );
  }

  @RequirePermission('system:dept:delete')
  @Delete(':id')
  @OperationLog('部门管理')
  @ApiOperation({ summary: '删除部门' })
  deleteDepartment(@Param('id') id: string) {
    return this.departmentService.deleteDepartment(Number(id));
  }
}
