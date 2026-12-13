<template>
  <Drawer title="文件详情" :width="500" :visible="visible" @close="handleClose">
    <Spin :spinning="loading" class="preview-drawer-inner-box">
      <Space direction="vertical">
        <template v-if="detailInfo.mimeType?.startsWith('image/')">
          <Image
            class="w-full h-[210px]"
            :src="thumbnailSrc || previewSrc"
            :preview="{
              src: previewSrc,
            }"
          />
        </template>
        <template v-else>
          <PreviewResource class="w-full h-[210px]" :url="previewSrc" :type="detailInfo.mimeType" />
        </template>
        <Descriptions bordered :column="1" size="small">
          <template v-for="key in detailInfoMap.keys()" :key="key">
            <Descriptions.Item
              :label="detailInfoMap.get(key)"
              :label-style="{ whiteSpace: 'nowrap' }"
            >
              {{ detailInfo[key] }}
            </Descriptions.Item>
          </template>
          <!-- mark -->
          <Descriptions.Item label="文件备注" :label-style="{ whiteSpace: 'nowrap' }">
            <Space direction="vertical" align="end">
              <Input.TextArea
                v-model:value="mark"
                :disabled="!$auth('netdisk:manage:mark')"
                placeholder="请输入文件备注"
                :maxlength="100"
                :rows="4"
                show-count
              />
              <a-button
                :loading="updateMarkLoading"
                :disabled="!$auth('netdisk:manage:mark')"
                type="primary"
                size="mini"
                @click="updateMark"
                >更新
              </a-button>
            </Space>
          </Descriptions.Item>
        </Descriptions>
      </Space>
    </Spin>
  </Drawer>
</template>

<script lang="ts" setup>
  import { ref, nextTick } from 'vue';
  import { Drawer, message, Spin, Image, Input, Descriptions, Space } from 'ant-design-vue';
  import { formatSizeUnits } from '@/utils';
  import { Api } from '@/api/';
  import { hasPermission } from '@/permission';
  import { formatToDateTime } from '@/utils/dateUtil';
  import PreviewResource from '@/components/basic/preview-resource/index.vue';

  defineOptions({
    name: 'FilePreviewDrawer',
  });

  const detailInfoMap = new Map([
    ['name', '文件名'],
    ['mimeType', '文件类型'],
    ['hash', '文件Hash'],
    ['fsize', '文件大小'],
    ['putTime', '上传时间'],
    ['uploader', '上传人员'],
  ] as const);

  const loading = ref(false);
  const visible = ref(false);
  const fileName = ref('');
  const filePath = ref('');

  type DetailKey = typeof detailInfoMap extends Map<infer K, unknown> ? K : never;
  /** 详情里的值都已格式化成展示用的字符串 */
  const detailInfo = ref<Partial<Record<DetailKey, string>>>({});
  const previewSrc = ref('');
  // 缩略图由后端按存储驱动生成（七牛走图片处理，S3 返回原图），前端不拼接驱动相关的参数
  const thumbnailSrc = ref('');
  const mark = ref('');
  const updateMarkLoading = ref(false);

  const open = async (name, path) => {
    visible.value = true;
    fileName.value = name;
    filePath.value = path;
    await nextTick();
    try {
      loading.value = true;
      const fileInfo = {
        name,
        path,
      };
      const data = await Api.netDiskManage.netDiskManageInfo(fileInfo);
      mark.value = data.mark;
      Array.from(detailInfoMap.keys()).forEach((key) => {
        if (key === 'fsize') {
          detailInfo.value.fsize = formatSizeUnits(data.fsize);
        } else if (key !== 'name') {
          detailInfo.value[key] = String(data[key] ?? '');
        }
      });
      detailInfo.value.putTime = formatToDateTime(data.putTime);
      detailInfo.value.name = name;
      if (hasPermission('netdisk:manage:download')) {
        // 可预览
        const [url, thumbnail] = await Promise.all([
          Api.netDiskManage.netDiskManageDownload(fileInfo),
          data.mimeType?.startsWith('image/')
            ? Api.netDiskManage.netDiskManagePreview(fileInfo)
            : Promise.resolve(''),
        ]);
        previewSrc.value = url;
        thumbnailSrc.value = thumbnail;
      }
    } catch {
      handleClose();
    } finally {
      loading.value = false;
    }
  };
  const updateMark = async () => {
    try {
      updateMarkLoading.value = true;
      await Api.netDiskManage.netDiskManageMark({
        name: fileName.value,
        path: filePath.value,
        mark: mark.value,
      });
      message.success('已更新文件备注');
    } finally {
      updateMarkLoading.value = false;
    }
  };
  const handleClose = () => {
    fileName.value = '';
    filePath.value = '';
    previewSrc.value = '';
    thumbnailSrc.value = '';
    mark.value = '';
    detailInfo.value = {};
    visible.value = false;
  };

  defineExpose({ open });
</script>
