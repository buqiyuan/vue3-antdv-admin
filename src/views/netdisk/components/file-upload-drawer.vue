<template>
  <div class="file-upload-drawer-container">
    <Drawer
      :title="title"
      :width="400"
      :visible="visible"
      :mask-closable="false"
      @close="handleClose"
    >
      <Upload.Dragger
        v-model:file-list="fileList"
        class="upload"
        drag
        action="noaction"
        :multiple="true"
        :custom-request="uploadFile"
      >
        <i class="el-icon-upload" />
        <div class="el-upload__text">将文件拖到此处，或<em>点击上传</em></div>
      </Upload.Dragger>
    </Drawer>
  </div>
</template>

<script lang="ts" setup>
  import { ref, computed, createVNode } from 'vue';
  import { isEmpty } from 'lodash-es';
  import * as qiniu from 'qiniu-js/esm';
  import { ExclamationCircleOutlined } from '@ant-design/icons-vue';
  import { Modal, Drawer, Upload, notification } from 'ant-design-vue';
  import type { UploadProps, UploadFile } from 'ant-design-vue';
  import { Api } from '@/api/';

  defineOptions({
    name: 'FileUploadDrawer',
  });

  type Ticket = API.UploadTicketInfo;
  type Progress = (percent: number) => void;
  /** 开始上传，返回取消函数 */
  type Uploader = (
    file: File,
    ticket: Ticket,
    onProgress: Progress,
    done: (error?: Error) => void,
  ) => () => void;

  const emit = defineEmits(['changed']);

  const visible = ref(false);
  const path = ref('');
  const fileList = ref<UploadFile[]>([]);
  /** 进行中的上传及其取消函数，关闭抽屉时逐个取消 */
  const pending = new Map<File, () => void>();
  let uploadedCount = 0;

  const title = computed(() => {
    return `上传文件到${
      isEmpty(path.value) ? '根' : path.value.substring(0, path.value.length - 1)
    }目录`;
  });

  /** 七牛：使用 qiniu-js 直传，上传凭证已限定目标键 */
  const uploadToQiniu: Uploader = (file, ticket, onProgress, done) => {
    const subscription = qiniu.upload(file, ticket.key, ticket.token!).subscribe({
      next: (res) => onProgress(res.total.percent),
      error: (err) => done(err),
      complete: () => done(),
    });
    return () => subscription.unsubscribe();
  };

  /** S3：按预签名地址直传。用 XHR 而不是 fetch，才能拿到上传进度 */
  const uploadToS3: Uploader = (file, ticket, onProgress, done) => {
    const xhr = new XMLHttpRequest();
    xhr.open(ticket.method ?? 'PUT', ticket.url!);
    // 这些请求头参与了签名，必须原样携带
    Object.entries(ticket.headers ?? {}).forEach(([name, value]) =>
      xhr.setRequestHeader(name, value),
    );
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress((event.loaded / event.total) * 100);
    };
    xhr.onload = () =>
      xhr.status >= 200 && xhr.status < 300
        ? done()
        : done(new Error(`对象存储返回 HTTP ${xhr.status}`));
    xhr.onerror = () => done(new Error('网络错误，请检查对象存储是否允许当前域名跨域上传'));
    xhr.send(file);
    return () => xhr.abort();
  };

  const uploaders: Record<Ticket['driver'], Uploader> = {
    qiniu: uploadToQiniu,
    s3: uploadToS3,
  };

  const open = (filePath: string) => {
    path.value = filePath;
    visible.value = true;
  };

  const handleClose = () => {
    if (pending.size > 0) {
      Modal.confirm({
        title: '关闭会取消未上传的文件，确认关闭吗？',
        icon: createVNode(ExclamationCircleOutlined),
        onOk: close,
      });
    } else {
      close();
    }
  };

  const close = () => {
    pending.forEach((cancel) => cancel());
    pending.clear();
    visible.value = false;
    path.value = '';
    fileList.value = [];
    if (uploadedCount > 0) {
      uploadedCount = 0;
      emit('changed');
    }
  };

  /** 每个文件单独申请凭证：凭证绑定目标路径和文件大小，服务端会拒绝同名文件和超限文件 */
  const uploadFile: UploadProps['customRequest'] = async (param) => {
    const { onProgress, onError, onSuccess } = param;
    const file = param.file as File;
    try {
      const ticket = await Api.netDiskManage.netDiskManageUploadTicket({
        path: path.value,
        name: file.name,
        size: file.size,
        mimeType: file.type || 'application/octet-stream',
      });
      await new Promise<void>((resolve, reject) => {
        const cancel = uploaders[ticket.driver](
          file,
          ticket,
          (percent) => onProgress?.({ percent }),
          (error) => (error ? reject(error) : resolve()),
        );
        pending.set(file, cancel);
      });
      uploadedCount++;
      onSuccess?.({});
      notification.success({ message: `上传${file.name}成功` });
    } catch (err) {
      onError?.(err as Error);
      notification.error({
        message: '上传进度提醒',
        description: `上传${file.name}文件失败！错误信息：${(err as Error)?.message ?? err}`,
        duration: 0,
      });
    } finally {
      pending.delete(file);
    }
  };

  defineExpose({
    open,
  });
</script>

<style lang="less"></style>
