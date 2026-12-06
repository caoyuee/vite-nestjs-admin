/**
 * @file dict-type.controller.ts
 * @description 字典类型控制器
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
import { CreateDictTypeDto } from './dto/create-dict-type.dto';
import { DictTypeListQueryDto } from './dto/dict-type-list-query.dto';
import { UpdateDictTypeDto } from './dto/update-dict-type.dto';
import { DictTypeService } from './dict-type.service';

/**
 * 字典类型控制器
 */
@ApiTags('字典类型')
@Controller('api/system/dict-types')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
export class DictTypeController {
  constructor(private readonly dictTypeService: DictTypeService) {}

  @RequireMenu('dictManage')
  @Get()
  @ApiOperation({ summary: '获取字典类型列表' })
  getDictTypeList(@Query() query: DictTypeListQueryDto) {
    return this.dictTypeService.getDictTypeList(query);
  }

  @Get(':id')
  @ApiOperation({ summary: '获取字典类型详情' })
  getDictTypeDetail(@Param('id') id: string) {
    return this.dictTypeService.getDictTypeDetail(Number(id));
  }

  @RequirePermission('system:dict:add')
  @Post()
  @OperationLog('字典管理')
  @ApiOperation({ summary: '创建字典类型' })
  createDictType(@Body() createDictTypeDto: CreateDictTypeDto) {
    return this.dictTypeService.createDictType(createDictTypeDto);
  }

  @RequirePermission('system:dict:edit')
  @Put(':id')
  @OperationLog('字典管理')
  @ApiOperation({ summary: '编辑字典类型' })
  updateDictType(
    @Param('id') id: string,
    @Body() updateDictTypeDto: UpdateDictTypeDto,
  ) {
    return this.dictTypeService.updateDictType(Number(id), updateDictTypeDto);
  }

  @RequirePermission('system:dict:delete')
  @Delete(':id')
  @OperationLog('字典管理')
  @ApiOperation({ summary: '删除字典类型' })
  deleteDictType(@Param('id') id: string) {
    return this.dictTypeService.deleteDictType(Number(id));
  }
}
