<template>
  <!-- WebGPU 3D渲染容器 -->
  <div ref="webGLContainer" class="webgpu-container">
    <!-- 3D渲染画布，使用ref绑定到Vue响应式变量 -->
    <div id="canvas" ref="canvas" style="width: 100%; height: 100%"></div>
  </div>
</template>


<script setup lang="ts" name="webgpu">
import { useThreeScene } from './composables/useThreeScene';

// Three.js 场景由组合式函数托管(初始化/渲染/销毁)
const { canvas, webGLContainer } = useThreeScene();
// 模板字符串 ref 关联 setup 变量(Vue 3 运行时行为);void 标记供 vue-tsc 使用检查
void canvas;
void webGLContainer;
</script>

<style lang="scss" scoped>
// 导入当前目录下的index.scss样式文件
@use './index';
</style>
