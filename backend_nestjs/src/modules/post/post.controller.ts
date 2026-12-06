/**
 * @file post.controller.ts
 * @description 岗位控制器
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
import { CreatePostDto } from './dto/create-post.dto';
import { PostListQueryDto } from './dto/post-list-query.dto';
import { UpdatePostDto } from './dto/update-post.dto';
import { PostService } from './post.service';

/**
 * 岗位控制器
 */
@ApiTags('岗位')
@Controller('api/system/posts')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
export class PostController {
  constructor(private readonly postService: PostService) {}

  @RequireMenu('postManage')
  @Get()
  @ApiOperation({ summary: '获取岗位列表' })
  getPostList(@Query() query: PostListQueryDto) {
    return this.postService.getPostList(query);
  }

  @Get(':id')
  @ApiOperation({ summary: '获取岗位详情' })
  getPostDetail(@Param('id') id: string) {
    return this.postService.getPostDetail(Number(id));
  }

  @RequirePermission('system:post:add')
  @Post()
  @OperationLog('岗位管理')
  @ApiOperation({ summary: '创建岗位' })
  createPost(@Body() createPostDto: CreatePostDto) {
    return this.postService.createPost(createPostDto);
  }

  @RequirePermission('system:post:edit')
  @Put(':id')
  @OperationLog('岗位管理')
  @ApiOperation({ summary: '编辑岗位' })
  updatePost(@Param('id') id: string, @Body() updatePostDto: UpdatePostDto) {
    return this.postService.updatePost(Number(id), updatePostDto);
  }

  @RequirePermission('system:post:delete')
  @Delete(':id')
  @OperationLog('岗位管理')
  @ApiOperation({ summary: '删除岗位' })
  deletePost(@Param('id') id: string) {
    return this.postService.deletePost(Number(id));
  }
}
