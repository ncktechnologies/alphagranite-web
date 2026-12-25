import { useState, useCallback, useEffect } from 'react';
import { useDropzone, type FileRejection } from 'react-dropzone';
import { MAX_UPLOAD_BATCH_BYTES, MAX_UPLOAD_BATCH_MB, MAX_UPLOAD_SIZE_MB, formatFileSize as formatUploadSize } from '@/lib/upload-limits';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Badge } from '@/components/ui/badge';
import { X, Upload, File, Image, Video, AlertCircle, LayoutGrid } from 'lucide-react';
import { toast } from 'sonner';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { onlyOptionValue } from '@/lib/single-option';
import { useTranslation } from '@/hooks/useTranslation';

export interface UploadEndpoint {
  mutationHook: () => any;
  endpointName: string;
}

export interface StageOption {
  value: string;
  label?: string;
}

export interface FileTypeOption {
  value: string;
  label?: string;
}

export interface UniversalUploadProps {
  // Required identifiers
  jobId?: number;
  entityId?: number | string;

  // Upload configuration
  uploadMutation: any;
  stages: StageOption[];
  fileTypes: FileTypeOption[];
  additionalParams?: Record<string, any>;

  // Callbacks
  onUploadComplete?: () => void;
  onClose?: () => void;

  // Customization
  title?: string;
  accept?: Record<string, string[]>;
  maxSizeMB?: number;
  multiple?: boolean;
  showStageSelect?: boolean;
  showFileTypeSelect?: boolean;
  defaultStage?: string;          // default stage value (used when dropdown hidden or preselected)
  defaultFileType?: string;       // default file type value (used when dropdown hidden or preselected)
}

interface FileWithPreview extends File {
  preview?: string;
}

export function UniversalUpload({
  jobId,
  entityId,
  uploadMutation,
  stages,
  fileTypes,
  additionalParams = {},
  onUploadComplete,
  onClose,
  title,
  accept = {
    'image/*': ['.jpeg', '.jpg', '.png', '.gif', '.webp'],
    'video/*': ['.mp4', '.webm', '.avi', '.mov'],
    'application/pdf': ['.pdf'],
    'application/msword': ['.doc'],
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['.docx'],
      'model/gltf+json': ['.gltf'],
      'model/gltf-binary': ['.glb'],
  },
  maxSizeMB = MAX_UPLOAD_SIZE_MB,
  multiple = true,
  showStageSelect = true,
  showFileTypeSelect = true,
  defaultStage,
  defaultFileType,
}: UniversalUploadProps) {
  const [files, setFiles] = useState<FileWithPreview[]>([]);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  // Initialize with default values if provided (useful when dropdowns are shown)
  // A dropdown with a single option has nothing to choose, so preselect it (P1-05).
  const initialStage = defaultStage || onlyOptionValue(stages.map((s) => s.value)) || '';
  const initialFileType = defaultFileType || onlyOptionValue(fileTypes.map((f) => f.value)) || '';
  const [selectedStage, setSelectedStage] = useState<string>(initialStage);
  const [selectedFileDesign, setSelectedFileDesign] = useState<string>(initialFileType);

  const { t, translateStage, translateFileType, translateFileLabel } = useTranslation();

  // When dropdowns are hidden, we still use the defaults (if any) in the upload.
  // The state variables may still be set, but the UI won't show the dropdowns.
  // The effective stage/file type for upload:
  const effectiveStage = showStageSelect ? selectedStage : (defaultStage || '');
  const effectiveFileType = showFileTypeSelect ? selectedFileDesign : (defaultFileType || '');

  // Update selected stage if defaultStage changes (rare, but ensures consistency)
  useEffect(() => {
    if (initialStage && selectedStage === '') {
      setSelectedStage(initialStage);
    }
  }, [initialStage, selectedStage]);

  useEffect(() => {
    if (initialFileType && selectedFileDesign === '') {
      setSelectedFileDesign(initialFileType);
    }
  }, [initialFileType, selectedFileDesign]);

  const onDrop = useCallback((acceptedFiles: File[]) => {
    const filesWithPreview = acceptedFiles.map(file => {
      const fileWithPreview = file as FileWithPreview;
      if (file.type.startsWith('image/')) {
        fileWithPreview.preview = URL.createObjectURL(file);
      }
      return fileWithPreview;
    });
    setFiles(prev => [...prev, ...filesWithPreview]);
  }, []);

  // Say why a file was left out; a file over the limit used to vanish without a word.
  const onDropRejected = useCallback((rejections: FileRejection[]) => {
    rejections.forEach(({ file, errors }) => {
      if (errors.some((e) => e.code === 'file-too-large')) {
        toast.error(t('UPLOAD.FILE_TOO_LARGE', { name: file.name, size: formatUploadSize(file.size), maxSizeMB }));
      } else {
        toast.error(t('UPLOAD.FILE_NOT_ACCEPTED', { name: file.name }));
      }
    });
  }, [t, maxSizeMB]);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    onDropRejected,
    accept,
    maxSize: maxSizeMB * 1024 * 1024,
    multiple,
  });

  const removeFile = (index: number) => {
    setFiles(prev => {
      const newFiles = [...prev];
      if (newFiles[index].preview) {
        URL.revokeObjectURL(newFiles[index].preview!);
      }
      newFiles.splice(index, 1);
      return newFiles;
    });
  };

  const getFileIcon = (file: File) => {
    if (file.type.startsWith('image/')) return <Image className="h-8 w-8 text-blue-500" />;
    if (file.type.startsWith('video/')) return <Video className="h-8 w-8 text-red-500" />;
    if (file.type.startsWith('model/')) return <LayoutGrid className="h-8 w-8 text-indigo-600" />;
    return <File className="h-8 w-8 text-muted-foreground" />;
  };

  const getFileTypeLabel = (file: File) => {
    return translateFileLabel(file.type);
  };

  const formatFileSize = (bytes: number) => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  const handleUpload = async () => {
    if (files.length === 0) {
      toast.error(t('VALIDATION.NO_FILES', { defaultMessage: 'Please select at least one file to upload' }));
      return;
    }

    // Validate required fields only when dropdown is shown and no default (or user hasn't selected)
    if (showStageSelect && !selectedStage) {
      toast.error(t('VALIDATION.STAGE_REQUIRED'));
      return;
    }
    if (showFileTypeSelect && !selectedFileDesign) {
      toast.error(t('VALIDATION.FILE_TYPE_REQUIRED'));
      return;
    }

    // Everything chosen travels in one request, which the server caps as a whole.
    const batchTotal = files.reduce((sum, file) => sum + file.size, 0);
    if (batchTotal > MAX_UPLOAD_BATCH_BYTES) {
      toast.error(t('UPLOAD.BATCH_TOO_LARGE', { total: formatUploadSize(batchTotal), maxBatchMB: MAX_UPLOAD_BATCH_MB }));
      return;
    }

    setUploading(true);
    setUploadProgress(0);

    try {
      // Simulate progress for better UX
      const progressInterval = setInterval(() => {
        setUploadProgress(prev => {
          if (prev >= 90) {
            clearInterval(progressInterval);
            return prev;
          }
          return prev + 10;
        });
      }, 200);

      // Prepare upload data
      const uploadData: any = {
        files,
        ...(jobId && { job_id: jobId }),
        ...(entityId && {
          operator_id: entityId,
          ...additionalParams
        }),
        // Send stage_name if we have an effective value (from selection or default)
        ...(effectiveStage && { stage_name: effectiveStage }),
        // Send file_design if we have an effective value
        ...(effectiveFileType && { file_design: effectiveFileType }),
      };

      await uploadMutation(uploadData).unwrap();

      clearInterval(progressInterval);
      setUploadProgress(100);

      toast.success(t('UPLOAD.SUCCESS', { count: files.length }));
      setFiles([]);

      // Cleanup previews
      files.forEach(file => {
        if (file.preview) {
          URL.revokeObjectURL(file.preview);
        }
      });

      // Reset selections after successful upload (but keep defaults for next upload)
      if (showStageSelect) setSelectedStage(initialStage);
      if (showFileTypeSelect) setSelectedFileDesign(initialFileType);

      onUploadComplete?.();
      onClose?.();
    } catch (error) {
      console.error('Upload failed:', error);
      toast.error(t('UPLOAD.FAILED'));
    } finally {
      setUploading(false);
      setUploadProgress(0);
    }
  };

  return (
    <Card className="w-full max-w-2xl mx-auto">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Upload className="h-5 w-5" />
          {title || t('UPLOAD.FILES.TITLE')}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* Stage Selection */}
        {showStageSelect && (
          <div className="space-y-2">
            <Label htmlFor="stage-select">{t('UPLOAD.STAGE_LABEL')}</Label>
            <Select value={selectedStage} onValueChange={setSelectedStage}>
              <SelectTrigger id="stage-select" className="w-full">
                <SelectValue placeholder={t('UPLOAD.STAGE_PLACEHOLDER')} />
              </SelectTrigger>
              <SelectContent>
                {stages.map((stage) => (
                  <SelectItem key={stage.value} value={stage.value}>
                    {stage.label || translateStage(stage.value)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">{t('UPLOAD.STAGE_HELP')}</p>
          </div>
        )}

        {/* File Type Selection */}
        {showFileTypeSelect && (
          <div className="space-y-2">
            <Label htmlFor="file-type-select">{t('UPLOAD.FILE_TYPE_LABEL')}</Label>
            <Select value={selectedFileDesign} onValueChange={setSelectedFileDesign}>
              <SelectTrigger id="file-type-select" className="w-full">
                <SelectValue placeholder={t('UPLOAD.FILE_TYPE_PLACEHOLDER')} />
              </SelectTrigger>
              <SelectContent>
                {fileTypes.map((type) => (
                  <SelectItem key={type.value} value={type.value}>
                    {type.label || translateFileType(type.value)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">{t('UPLOAD.FILE_TYPE_HELP')}</p>
          </div>
        )}

        {/* Dropzone */}
        <div
          {...getRootProps()}
          className={`border-2 border-dashed rounded-lg p-8 text-center cursor-pointer transition-colors ${
            isDragActive
              ? 'border-blue-500 bg-blue-50'
              : 'border-input hover:border-input-hover'
          }`}
        >
          <input {...getInputProps()} />
          <Upload className="h-12 w-12 text-placeholder mx-auto mb-4" />
          {isDragActive ? (
            <p className="text-lg text-blue-600">{t('UPLOAD.DROP_ACTIVE', { defaultMessage: 'Drop the files here...' })}</p>
          ) : (
            <div>
              <p className="text-lg text-secondary-foreground mb-2">
                {t('UPLOAD.DRAG_DROP')}
              </p>
              <p className="text-sm text-muted-foreground">
                {t('UPLOAD.SUPPORTS', { maxSizeMB })}
              </p>
            </div>
          )}
        </div>

        {/* File List */}
        {files.length > 0 && (
          <div className="space-y-3">
            <h4 className="font-semibold">{t('UPLOAD.SELECTED_FILES', { count: files.length })}</h4>
            <div className="space-y-2 max-h-60 overflow-y-auto">
              {files.map((file, index) => (
                <div key={index} className="flex items-center gap-3 p-3 border rounded-lg">
                  {getFileIcon(file)}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <Badge variant="outline" className="text-xs">
                        {getFileTypeLabel(file)}
                      </Badge>
                      <span className="text-sm font-medium truncate">{file.name}</span>
                    </div>
                    <p className="text-xs text-muted-foreground">{formatFileSize(file.size)}</p>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => removeFile(index)}
                    disabled={uploading}
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Upload Progress */}
        {uploading && (
          <div className="space-y-2">
            <div className="flex justify-between text-sm">
              <span>{t('UPLOAD.PROGRESS')}</span>
              <span>{uploadProgress}%</span>
            </div>
            <Progress value={uploadProgress} className="w-full" />
          </div>
        )}

        {/* Error Message */}
        {files.length > 0 && files.some(file => file.size > maxSizeMB * 1024 * 1024) && (
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>
              {t('UPLOAD.MAX_SIZE_WARNING', { maxSizeMB })}
            </AlertDescription>
          </Alert>
        )}

        {/* Action Buttons */}
        <div className="flex justify-end gap-3">
          <Button variant="outline" onClick={onClose} disabled={uploading}>
            {t('COMMON.CANCEL')}
          </Button>
          <Button
            onClick={handleUpload}
            disabled={
              files.length === 0 ||
              uploading ||
              (showStageSelect && !selectedStage) ||
              (showFileTypeSelect && !selectedFileDesign)
            }
          >
            {uploading ? t('COMMON.UPLOADING') : t('UPLOAD.BUTTON', { count: files.length, s: files.length !== 1 ? 's' : '' })}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}