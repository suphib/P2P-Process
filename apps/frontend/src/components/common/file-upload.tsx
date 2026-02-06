'use client';

import { useState, useCallback } from 'react';
import { useDropzone } from 'react-dropzone';
import { cn } from '@/lib/utils';
import { Upload, File, X, CheckCircle2, AlertCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface FileUploadProps {
  accept?: Record<string, string[]>;
  maxFiles?: number;
  maxSize?: number;
  onUpload: (files: File[]) => Promise<void>;
  className?: string;
}

interface UploadFileState {
  file: File;
  progress: number;
  status: 'pending' | 'uploading' | 'done' | 'error';
  error?: string;
}

export function FileUpload({
  accept,
  maxFiles = 10,
  maxSize = 50 * 1024 * 1024,
  onUpload,
  className,
}: FileUploadProps) {
  const [files, setFiles] = useState<UploadFileState[]>([]);
  const [isUploading, setIsUploading] = useState(false);

  const onDrop = useCallback((acceptedFiles: File[]) => {
    const newFiles = acceptedFiles.map((file) => ({
      file,
      progress: 0,
      status: 'pending' as const,
    }));
    setFiles((prev) => [...prev, ...newFiles]);
  }, []);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept,
    maxFiles,
    maxSize,
  });

  const removeFile = (index: number) => {
    setFiles((prev) => prev.filter((_, i) => i !== index));
  };

  const handleUpload = async () => {
    if (files.length === 0 || isUploading) return;
    setIsUploading(true);

    setFiles((prev) =>
      prev.map((f) =>
        f.status === 'pending' ? { ...f, status: 'uploading' as const, progress: 50 } : f
      )
    );

    try {
      const pendingFiles = files
        .filter((f) => f.status === 'pending' || f.status === 'uploading')
        .map((f) => f.file);
      await onUpload(pendingFiles);
      setFiles((prev) =>
        prev.map((f) =>
          f.status === 'uploading'
            ? { ...f, status: 'done' as const, progress: 100 }
            : f
        )
      );
    } catch (err) {
      setFiles((prev) =>
        prev.map((f) =>
          f.status === 'uploading'
            ? {
                ...f,
                status: 'error' as const,
                error: err instanceof Error ? err.message : 'Upload fehlgeschlagen',
              }
            : f
        )
      );
    } finally {
      setIsUploading(false);
    }
  };

  const formatFileSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  return (
    <div className={cn('space-y-4', className)}>
      <div
        {...getRootProps()}
        className={cn(
          'flex flex-col items-center justify-center rounded-lg border-2 border-dashed p-8 transition-colors cursor-pointer',
          isDragActive
            ? 'border-primary bg-primary/5'
            : 'border-muted-foreground/25 hover:border-primary/50'
        )}
      >
        <input {...getInputProps()} />
        <Upload className="h-10 w-10 text-muted-foreground mb-3" />
        {isDragActive ? (
          <p className="text-sm text-primary font-medium">
            Dateien hier ablegen...
          </p>
        ) : (
          <div className="text-center">
            <p className="text-sm font-medium">
              Dateien hierher ziehen oder klicken zum Auswählen
            </p>
            <p className="text-xs text-muted-foreground mt-1">
              Max. {maxFiles} Dateien, bis zu {formatFileSize(maxSize)}
            </p>
          </div>
        )}
      </div>

      {files.length > 0 && (
        <div className="space-y-2">
          {files.map((f, index) => (
            <div
              key={`${f.file.name}-${index}`}
              className="flex items-center gap-3 rounded-lg border p-3"
            >
              <File className="h-5 w-5 text-muted-foreground shrink-0" />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium truncate">{f.file.name}</p>
                <p className="text-xs text-muted-foreground">
                  {formatFileSize(f.file.size)}
                </p>
                {f.status === 'uploading' && (
                  <div className="mt-1 h-1.5 w-full rounded-full bg-muted overflow-hidden">
                    <div
                      className="h-full bg-primary rounded-full transition-all"
                      style={{ width: `${f.progress}%` }}
                    />
                  </div>
                )}
                {f.status === 'error' && (
                  <p className="text-xs text-red-600 mt-0.5">{f.error}</p>
                )}
              </div>
              <div className="shrink-0">
                {f.status === 'done' && (
                  <CheckCircle2 className="h-5 w-5 text-green-600" />
                )}
                {f.status === 'error' && (
                  <AlertCircle className="h-5 w-5 text-red-600" />
                )}
                {(f.status === 'pending' || f.status === 'error') && (
                  <button
                    onClick={() => removeFile(index)}
                    className="p-1 hover:bg-muted rounded"
                  >
                    <X className="h-4 w-4 text-muted-foreground" />
                  </button>
                )}
              </div>
            </div>
          ))}

          <div className="flex justify-end gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setFiles([])}
              disabled={isUploading}
            >
              Alle entfernen
            </Button>
            <Button
              size="sm"
              onClick={handleUpload}
              disabled={
                isUploading ||
                files.filter((f) => f.status === 'pending').length === 0
              }
            >
              {isUploading ? 'Wird hochgeladen...' : 'Hochladen'}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
