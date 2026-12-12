import { useEffect, useRef, useState } from 'react';
import { api } from '@/src/services/api-client';

const maxLogoBytes = 2 * 1024 * 1024;
const allowedTypes = new Set(['image/jpeg', 'image/png', 'image/webp']);

interface EmployerLogoManagerProps {
  organizationName: string;
  logoUrl?: string | null;
  onLogoChange: (logoUrl: string | null) => void;
}

function readImageDimensions(file: File): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve({ width: image.naturalWidth, height: image.naturalHeight });
    };
    image.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('The selected file is not a readable image.'));
    };
    image.src = objectUrl;
  });
}

function readBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') {
        reject(new Error('The selected image could not be read.'));
        return;
      }
      const separator = reader.result.indexOf(',');
      if (separator < 0) {
        reject(new Error('The selected image data is invalid.'));
        return;
      }
      resolve(reader.result.slice(separator + 1));
    };
    reader.onerror = () => reject(new Error('The selected image could not be read.'));
    reader.readAsDataURL(file);
  });
}

export function EmployerLogoManager({ organizationName, logoUrl, onLogoChange }: EmployerLogoManagerProps) {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const selectionRequestId = useRef(0);

  useEffect(() => () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
  }, [previewUrl]);

  const clearSelection = () => {
    selectionRequestId.current += 1;
    setSelectedFile(null);
    setPreviewUrl(null);
    setError(null);
    if (inputRef.current) inputRef.current.value = '';
  };

  const selectFile = async (file?: File) => {
    if (!file) return;
    const requestId = ++selectionRequestId.current;
    setError(null);
    setStatus(null);
    setSelectedFile(null);
    setPreviewUrl(null);
    if (!allowedTypes.has(file.type)) {
      setError('Choose a JPG, PNG, or WebP image. SVG files are not accepted.');
      return;
    }
    if (file.size > maxLogoBytes) {
      setError('Organization logos must be 2 MB or smaller.');
      return;
    }
    try {
      const dimensions = await readImageDimensions(file);
      if (requestId !== selectionRequestId.current) return;
      if (dimensions.width < 32 || dimensions.height < 32
        || dimensions.width > 4096 || dimensions.height > 4096
        || dimensions.width * dimensions.height > 12_000_000) {
        setError('Use an image between 32 and 4096 pixels per side, with no more than 12 megapixels.');
        return;
      }
      setSelectedFile(file);
      setPreviewUrl(URL.createObjectURL(file));
    } catch (selectionError) {
      if (requestId !== selectionRequestId.current) return;
      setError(selectionError instanceof Error ? selectionError.message : 'The selected image could not be validated.');
    }
  };

  const upload = async () => {
    if (!selectedFile) return;
    setUploading(true);
    setProgress(0);
    setError(null);
    setStatus(null);
    try {
      const data = await readBase64(selectedFile);
      const result = await api.uploadProfileImage('logo', data, setProgress);
      onLogoChange(result.url);
      clearSelection();
      setStatus('Organization logo saved.');
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : 'Logo upload failed. Please try again.');
    } finally {
      setUploading(false);
    }
  };

  const remove = async () => {
    if (!logoUrl || !window.confirm('Remove the organization logo?')) return;
    setUploading(true);
    setError(null);
    setStatus(null);
    try {
      await api.removeProfileImage('logo');
      onLogoChange(null);
      setStatus('Organization logo removed.');
    } catch (removeError) {
      setError(removeError instanceof Error ? removeError.message : 'Logo could not be removed. Please try again.');
    } finally {
      setUploading(false);
    }
  };

  const initials = organizationName.trim().split(/\s+/).slice(0, 2).map((part) => part[0] || '').join('').toUpperCase() || 'OR';

  return (
    <section className="mt-5 border-t border-slate-100 pt-5 dark:border-slate-800" aria-labelledby="employer-logo-title">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
        <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-slate-200 bg-slate-50 text-lg font-bold text-cyan-800 dark:border-slate-700 dark:bg-slate-950 dark:text-cyan-200">
          {previewUrl || logoUrl
            ? <img src={previewUrl || logoUrl || undefined} alt={`${organizationName} logo preview`} className="h-full w-full object-contain p-2" />
            : <span aria-hidden="true">{initials}</span>}
        </div>
        <div className="min-w-0 flex-1">
          <h4 id="employer-logo-title" className="text-sm font-bold text-slate-900 dark:text-white">Organization logo</h4>
          <p className="mt-1 text-xs leading-5 text-slate-600 dark:text-slate-400">JPG, PNG, or WebP · 2 MB maximum · 32–4096 pixels per side · SVG is not supported.</p>
          <label className="mt-3 inline-flex min-h-10 cursor-pointer items-center rounded-lg border border-cyan-200 px-3 text-xs font-semibold text-cyan-900 hover:bg-cyan-50 dark:border-cyan-900 dark:text-cyan-200 dark:hover:bg-cyan-950/40">
            {selectedFile ? 'Choose a different image' : logoUrl ? 'Replace logo' : 'Choose logo'}
            <input
              ref={inputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="sr-only"
              disabled={uploading}
              onChange={(event) => void selectFile(event.target.files?.[0])}
            />
          </label>
          {selectedFile && <span className="ml-3 text-xs text-slate-600 dark:text-slate-400">{selectedFile.name} · {(selectedFile.size / 1024).toFixed(0)} KB</span>}
          {selectedFile && <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" onClick={() => void upload()} disabled={uploading} className="min-h-10 rounded-lg bg-cyan-700 px-3 text-xs font-semibold text-white hover:bg-cyan-800 disabled:cursor-not-allowed disabled:opacity-60">
              {uploading ? `Uploading${progress ? ` ${progress}%` : '…'}` : 'Save logo'}
            </button>
            <button type="button" onClick={clearSelection} disabled={uploading} className="min-h-10 rounded-lg border border-slate-300 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800">Cancel</button>
          </div>}
          {logoUrl && !selectedFile && <button type="button" onClick={() => void remove()} disabled={uploading} className="mt-3 min-h-10 rounded-lg border border-rose-200 px-3 text-xs font-semibold text-rose-800 hover:bg-rose-50 disabled:opacity-60 dark:border-rose-900 dark:text-rose-300 dark:hover:bg-rose-950/30">Remove logo</button>}
          {error && <p role="alert" className="mt-2 text-xs text-rose-700 dark:text-rose-300">{error}</p>}
          {status && <p role="status" className="mt-2 text-xs text-emerald-700 dark:text-emerald-300">{status}</p>}
          {uploading && selectedFile && <progress className="mt-2 block h-1.5 w-full accent-cyan-700" max={100} value={progress} aria-label="Logo upload progress" />}
        </div>
      </div>
    </section>
  );
}
