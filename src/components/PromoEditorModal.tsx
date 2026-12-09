import React, { useEffect, useRef, useState } from 'react';
import { Cloud, Film, Image as ImageIcon, Link2, Upload, X } from 'lucide-react';
import {
  PromoFitMode,
  PromoItem,
  PromoMediaType,
  PromoSourceKind,
  StorageCapabilities,
  TemplateTheme,
} from '../types/promo';
import { uploadPromoMedia } from '../utils/cloudSync';
import { formatFileSize } from '../utils/mediaStorage';
import { PromoVisualRenderer } from './PromoVisualRenderer';

interface PromoEditorModalProps {
  isOpen: boolean;
  initialMode: PromoMediaType;
  editingPromo: PromoItem | null;
  resolvedUrls: Record<string, string>;
  capabilities: StorageCapabilities | null;
  onClose: () => void;
  onSave: (promo: PromoItem, newObjectUrl?: { mediaId: string; url: string }) => void;
}

export const PromoEditorModal: React.FC<PromoEditorModalProps> = ({
  isOpen,
  initialMode,
  editingPromo,
  resolvedUrls,
  capabilities,
  onClose,
  onSave,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const uploadAbortRef = useRef<AbortController | null>(null);

  const [type, setType] = useState<PromoMediaType>(initialMode);
  const [sourceKind, setSourceKind] = useState<PromoSourceKind>('uploaded');
  const [mediaUrl, setMediaUrl] = useState('');
  const [mediaId, setMediaId] = useState<string | undefined>(undefined);
  const [pendingBlob, setPendingBlob] = useState<Blob | null>(null);
  const [pendingPreviewUrl, setPendingPreviewUrl] = useState<string | undefined>(undefined);
  const [fileName, setFileName] = useState<string | undefined>(undefined);
  const [fileSize, setFileSize] = useState<number | undefined>(undefined);
  const [mimeType, setMimeType] = useState<string | undefined>(undefined);

  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [offerLabel, setOfferLabel] = useState('');
  const [validUntil, setValidUntil] = useState('');
  const [durationSec, setDurationSec] = useState(8);
  const [playFullVideo, setPlayFullVideo] = useState(true);
  const [fitMode, setFitMode] = useState<PromoFitMode>('cover');
  const [showOverlay, setShowOverlay] = useState(true);
  const [active, setActive] = useState(true);
  const [templateTheme, setTemplateTheme] = useState<TemplateTheme>('forest');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);

  useEffect(() => {
    if (!isOpen) {
      uploadAbortRef.current?.abort();
      uploadAbortRef.current = null;
      return;
    }
    setErrorMsg(null);
    setPendingBlob(null);
    setPendingPreviewUrl(undefined);
    setUploadProgress(null);

    if (editingPromo) {
      setType(editingPromo.type);
      setSourceKind(editingPromo.sourceKind);
      setMediaUrl(editingPromo.mediaUrl ?? '');
      setMediaId(editingPromo.mediaId);
      setFileName(editingPromo.fileName);
      setFileSize(editingPromo.fileSize);
      setMimeType(editingPromo.mimeType);
      setTitle(editingPromo.title);
      setSubtitle(editingPromo.subtitle);
      setOfferLabel(editingPromo.offerLabel);
      setValidUntil(editingPromo.validUntil);
      setDurationSec(editingPromo.durationSec);
      setPlayFullVideo(editingPromo.playFullVideo);
      setFitMode(editingPromo.fitMode);
      setShowOverlay(editingPromo.showOverlay);
      setActive(editingPromo.active);
      setTemplateTheme(editingPromo.templateTheme ?? 'forest');
    } else {
      setType(initialMode);
      setSourceKind('uploaded');
      setMediaUrl('');
      setMediaId(undefined);
      setFileName(undefined);
      setFileSize(undefined);
      setMimeType(undefined);
      setTitle(initialMode === 'video' ? 'New Video Promotion' : 'New Image Promotion');
      setSubtitle('');
      setOfferLabel('');
      setValidUntil('');
      setDurationSec(initialMode === 'video' ? 15 : 8);
      setPlayFullVideo(initialMode === 'video');
      setFitMode('contain');
      setShowOverlay(false);
      setActive(true);
      setTemplateTheme('forest');
    }
  }, [isOpen, editingPromo, initialMode]);

  useEffect(() => {
    return () => {
      if (pendingPreviewUrl) {
        URL.revokeObjectURL(pendingPreviewUrl);
      }
    };
  }, [pendingPreviewUrl]);

  if (!isOpen) return null;

  const handleFileChange = (file: File | null) => {
    if (!file) return;
    setErrorMsg(null);

    const isVideoFile = file.type.startsWith('video/');
    const isImageFile = file.type.startsWith('image/');

    if (!isVideoFile && !isImageFile) {
      setErrorMsg('Please select a valid video (MP4, WebM, MOV) or image (JPG, PNG, WebP, GIF) file.');
      return;
    }

    const detectedType: PromoMediaType = isVideoFile ? 'video' : 'image';
    setType(detectedType);
    setSourceKind('uploaded');
    setFileName(file.name);
    setFileSize(file.size);
    setMimeType(file.type);
    setPendingBlob(file);

    if (pendingPreviewUrl) {
      URL.revokeObjectURL(pendingPreviewUrl);
    }
    const nextUrl = URL.createObjectURL(file);
    setPendingPreviewUrl(nextUrl);

    if (!editingPromo && (title === 'New Video Promotion' || title === 'New Image Promotion' || !title.trim())) {
      const cleanedName = file.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ');
      setTitle(cleanedName);
    }
    if (detectedType === 'video') {
      setPlayFullVideo(true);
    }
  };

  const handleCloseModal = () => {
    if (saving && uploadAbortRef.current) {
      uploadAbortRef.current.abort();
      uploadAbortRef.current = null;
    }
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (sourceKind === 'uploaded' && !pendingBlob && !mediaId && !mediaUrl.trim()) {
      setErrorMsg(`Please upload a ${type} file or switch to Media URL.`);
      return;
    }

    if (sourceKind === 'url' && !mediaUrl.trim()) {
      setErrorMsg(`Please enter a valid ${type} URL.`);
      return;
    }

    setSaving(true);
    setUploadProgress(sourceKind === 'uploaded' && pendingBlob ? 0 : null);
    const controller = new AbortController();
    uploadAbortRef.current = controller;

    try {
      let finalMediaId = mediaId;
      let finalMediaUrl = mediaUrl.trim() || undefined;
      let createdUrlPayload: { mediaId: string; url: string } | undefined;

      if (sourceKind === 'uploaded' && pendingBlob) {
        const uploaded = await uploadPromoMedia(pendingBlob, {
          fileName,
          mimeType,
          mediaType: type,
          capabilities,
          abortSignal: controller.signal,
          onProgress: (pct) => setUploadProgress(pct),
        });
        finalMediaUrl = uploaded.mediaUrl;
        finalMediaId = uploaded.mediaId;
        if (uploaded.mediaId && uploaded.objectPreviewUrl) {
          createdUrlPayload = {
            mediaId: uploaded.mediaId,
            url: uploaded.objectPreviewUrl,
          };
        }
      }

      const nextPromo: PromoItem = {
        id: editingPromo?.id ?? `promo-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        type,
        sourceKind,
        mediaId: sourceKind === 'uploaded' ? finalMediaId : undefined,
        mediaUrl:
          sourceKind === 'uploaded'
            ? finalMediaUrl
            : sourceKind === 'url'
            ? mediaUrl.trim()
            : undefined,
        fileName: sourceKind === 'uploaded' ? fileName : undefined,
        fileSize: sourceKind === 'uploaded' ? fileSize : undefined,
        mimeType: sourceKind === 'uploaded' ? mimeType : undefined,
        title: title.trim() || 'SIBS Mart Promotion',
        subtitle: subtitle.trim(),
        offerLabel: offerLabel.trim(),
        validUntil: validUntil.trim(),
        durationSec: Math.max(3, Math.min(300, Number(durationSec) || 8)),
        playFullVideo: type === 'video' ? playFullVideo : false,
        fitMode,
        showOverlay,
        active,
        templateTheme: sourceKind === 'template' ? templateTheme : undefined,
        updatedAt: Date.now(),
      };

      onSave(nextPromo, createdUrlPayload);
      onClose();
    } catch (error) {
      if (controller.signal.aborted) {
        setErrorMsg('Upload cancelled.');
      } else {
        setErrorMsg(
          error instanceof Error
            ? error.message
            : 'Could not upload or save media. Please try again.'
        );
      }
    } finally {
      uploadAbortRef.current = null;
      setSaving(false);
      setUploadProgress(null);
    }
  };

  const previewPromo: PromoItem = {
    id: editingPromo?.id ?? 'preview-draft',
    type,
    sourceKind,
    mediaId,
    mediaUrl: mediaUrl.trim(),
    fileName,
    fileSize,
    mimeType,
    title: title || 'SIBS Mart Promotion',
    subtitle,
    offerLabel,
    validUntil,
    durationSec,
    playFullVideo,
    fitMode,
    showOverlay,
    active,
    templateTheme,
    updatedAt: Date.now(),
  };

  const previewResolvedUrl =
    pendingPreviewUrl ?? (mediaId ? resolvedUrls[mediaId] : undefined);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="promo-editor-title"
    >
      <div className="bg-white border border-[#D4E2D6] rounded-2xl w-full max-w-3xl shadow-xl overflow-hidden my-auto max-h-[92vh] flex flex-col">
        <div className="px-6 py-4 border-b border-[#E5EEE6] flex items-center justify-between gap-4">
          <h2 id="promo-editor-title" className="font-display text-lg font-bold text-[#0E2414]">
            {editingPromo ? 'Edit Promotion' : 'Insert New Promotion'}
          </h2>
          <button
            type="button"
            onClick={handleCloseModal}
            aria-label="Close editor"
            className="p-2 rounded-lg text-[#43614B] hover:bg-[#F2F7F2] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="overflow-y-auto p-6 space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#2A4732] mb-1.5">
                  Media Format
                </label>
                <div className="grid grid-cols-2 gap-2 p-1 bg-[#EDF3EE] rounded-lg">
                  <button
                    type="button"
                    onClick={() => {
                      setType('video');
                      if (sourceKind === 'template') setSourceKind('uploaded');
                    }}
                    className={`flex items-center justify-center gap-2 py-2 px-3 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                      type === 'video'
                        ? 'bg-white text-[#0B4A1E] shadow-xs'
                        : 'text-[#3D5B45] hover:text-[#0B4A1E]'
                    }`}
                  >
                    <Film className="w-4 h-4" />
                    <span>Video Promo</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setType('image')}
                    className={`flex items-center justify-center gap-2 py-2 px-3 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                      type === 'image'
                        ? 'bg-white text-[#0B4A1E] shadow-xs'
                        : 'text-[#3D5B45] hover:text-[#0B4A1E]'
                    }`}
                  >
                    <ImageIcon className="w-4 h-4" />
                    <span>Image Promo</span>
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#2A4732] mb-1.5">
                  Media Source
                </label>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setSourceKind('uploaded')}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                      sourceKind === 'uploaded'
                        ? 'bg-[#0B4A1E] text-white border-[#0B4A1E]'
                        : 'bg-white text-[#35533E] border-[#C9D9CB] hover:border-[#0B4A1E]'
                    }`}
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Upload File</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSourceKind('url')}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                      sourceKind === 'url'
                        ? 'bg-[#0B4A1E] text-white border-[#0B4A1E]'
                        : 'bg-white text-[#35533E] border-[#C9D9CB] hover:border-[#0B4A1E]'
                    }`}
                  >
                    <Link2 className="w-3.5 h-3.5" />
                    <span>Media URL</span>
                  </button>
                  {type === 'image' && (
                    <button
                      type="button"
                      onClick={() => {
                        setSourceKind('template');
                        setShowOverlay(true);
                      }}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                        sourceKind === 'template'
                          ? 'bg-[#0B4A1E] text-white border-[#0B4A1E]'
                          : 'bg-white text-[#35533E] border-[#C9D9CB] hover:border-[#0B4A1E]'
                      }`}
                    >
                      <span>Store Banner</span>
                    </button>
                  )}
                </div>
              </div>

              {sourceKind === 'uploaded' && (
                <div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept={type === 'video' ? 'video/*' : 'image/*'}
                    onChange={(e) => handleFileChange(e.target.files?.[0] ?? null)}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      const dropped = e.dataTransfer.files?.[0] ?? null;
                      handleFileChange(dropped);
                    }}
                    className="w-full border border-dashed border-[#9BB9A0] hover:border-[#0B4A1E] bg-[#F7FBF7] rounded-xl p-5 text-center transition-colors cursor-pointer"
                  >
                    <Upload className="w-6 h-6 text-[#0B4A1E] mx-auto mb-2" />
                    <p className="text-sm font-semibold text-[#112416]">
                      {fileName ? 'Replace uploaded file' : `Choose ${type} file or drop here`}
                    </p>
                    <p className="text-xs text-[#4A6852] mt-1">
                      {fileName
                        ? `${fileName}${fileSize ? ` · ${formatFileSize(fileSize)}` : ''}`
                        : type === 'video'
                        ? 'Supports MP4, WebM, MOV up to 500 MB'
                        : 'Supports JPG, PNG, WebP, GIF'}
                    </p>
                    <p className="mt-2 inline-flex items-center gap-1.5 text-[11px] font-medium text-[#0B4A1E]">
                      <Cloud className="w-3.5 h-3.5" />
                      <span>
                        {capabilities?.hasBlob
                          ? 'Uploads directly to Vercel Cloud Storage (persists across all devices)'
                          : capabilities?.mode === 'unconfigured'
                          ? 'Connect Vercel Blob in Project Storage to upload files'
                          : 'Saves to local dev server & syncs with devices on your network'}
                      </span>
                    </p>
                  </button>
                </div>
              )}

              {sourceKind === 'url' && (
                <div>
                  <label htmlFor="promo-media-url" className="block text-xs font-semibold text-[#2A4732] mb-1">
                    Direct {type === 'video' ? 'Video' : 'Image'} URL
                  </label>
                  <input
                    id="promo-media-url"
                    type="url"
                    value={mediaUrl}
                    onChange={(e) => setMediaUrl(e.target.value)}
                    placeholder={
                      type === 'video'
                        ? 'https://example.com/promo-video.mp4'
                        : 'https://example.com/promo-flyer.jpg'
                    }
                    className="w-full px-3.5 py-2 text-sm bg-white border border-[#C7D8C9] rounded-lg focus:outline-none focus:border-[#0B4A1E]"
                  />
                </div>
              )}

              {sourceKind === 'template' && (
                <div>
                  <label className="block text-xs font-semibold text-[#2A4732] mb-1.5">
                    Banner Color Style
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {(['forest', 'lime', 'alabaster'] as TemplateTheme[]).map((theme) => (
                      <button
                        key={theme}
                        type="button"
                        onClick={() => setTemplateTheme(theme)}
                        className={`py-2 px-3 text-xs font-semibold rounded-lg border capitalize cursor-pointer ${
                          templateTheme === theme
                            ? 'border-[#0B4A1E] bg-[#EEF5EF] text-[#0B4A1E]'
                            : 'border-[#D4E2D6] text-[#3D5B45]'
                        }`}
                      >
                        {theme}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div>
              <p className="text-xs font-semibold text-[#2A4732] mb-1.5">Live Slide Preview</p>
              <div className="aspect-video w-full rounded-xl overflow-hidden border border-[#D4E2D6] bg-[#09150D]">
                <PromoVisualRenderer
                  promo={previewPromo}
                  resolvedUrl={previewResolvedUrl}
                  isPlaying
                  muted
                />
              </div>
              {sourceKind !== 'template' && (
                <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <label className="inline-flex items-center gap-2 text-[#233F2A] font-medium cursor-pointer">
                    <input
                      type="checkbox"
                      checked={showOverlay}
                      onChange={(e) => setShowOverlay(e.target.checked)}
                      className="accent-[#0B4A1E] w-4 h-4"
                    />
                    <span>Show text overlay on media</span>
                  </label>

                  <div className="flex items-center gap-1.5">
                    <span className="text-[#4A6852]">Fit:</span>
                    <button
                      type="button"
                      onClick={() => setFitMode('contain')}
                      className={`px-2 py-1 rounded text-xs font-medium cursor-pointer ${
                        fitMode === 'contain'
                          ? 'bg-[#0B4A1E] text-white'
                          : 'bg-[#EEF3EE] text-[#35533E]'
                      }`}
                    >
                      Contain
                    </button>
                    <button
                      type="button"
                      onClick={() => setFitMode('cover')}
                      className={`px-2 py-1 rounded text-xs font-medium cursor-pointer ${
                        fitMode === 'cover'
                          ? 'bg-[#0B4A1E] text-white'
                          : 'bg-[#EEF3EE] text-[#35533E]'
                      }`}
                    >
                      Cover
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-[#E5EEE6]">
            <div className="sm:col-span-2">
              <label htmlFor="promo-title" className="block text-xs font-semibold text-[#2A4732] mb-1">
                Promotion Title
              </label>
              <input
                id="promo-title"
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Promo Akhir Pekan SIBS Mart"
                className="w-full px-3.5 py-2 text-sm bg-white border border-[#C7D8C9] rounded-lg focus:outline-none focus:border-[#0B4A1E]"
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="promo-subtitle" className="block text-xs font-semibold text-[#2A4732] mb-1">
                Description / Offer Details (optional)
              </label>
              <textarea
                id="promo-subtitle"
                rows={2}
                value={subtitle}
                onChange={(e) => setSubtitle(e.target.value)}
                placeholder="e.g., Diskon khusus untuk member dan paket hemat keluarga."
                className="w-full px-3.5 py-2 text-sm bg-white border border-[#C7D8C9] rounded-lg focus:outline-none focus:border-[#0B4A1E]"
              />
            </div>

            <div>
              <label htmlFor="promo-offer" className="block text-xs font-semibold text-[#2A4732] mb-1">
                Highlight Price or Discount (optional)
              </label>
              <input
                id="promo-offer"
                type="text"
                value={offerLabel}
                onChange={(e) => setOfferLabel(e.target.value)}
                placeholder="e.g., Hemat 20% or Rp 49.000"
                className="w-full px-3.5 py-2 text-sm bg-white border border-[#C7D8C9] rounded-lg focus:outline-none focus:border-[#0B4A1E]"
              />
            </div>

            <div>
              <label htmlFor="promo-valid" className="block text-xs font-semibold text-[#2A4732] mb-1">
                Validity Note (optional)
              </label>
              <input
                id="promo-valid"
                type="text"
                value={validUntil}
                onChange={(e) => setValidUntil(e.target.value)}
                placeholder="e.g., Berlaku s/d 31 Des 2026"
                className="w-full px-3.5 py-2 text-sm bg-white border border-[#C7D8C9] rounded-lg focus:outline-none focus:border-[#0B4A1E]"
              />
            </div>

            <div>
              <label htmlFor="promo-duration" className="block text-xs font-semibold text-[#2A4732] mb-1">
                Display Duration (seconds)
              </label>
              <input
                id="promo-duration"
                type="number"
                min={3}
                max={300}
                disabled={type === 'video' && playFullVideo}
                value={durationSec}
                onChange={(e) => setDurationSec(Number(e.target.value))}
                className="w-full px-3.5 py-2 text-sm font-mono tabular-nums bg-white border border-[#C7D8C9] rounded-lg focus:outline-none focus:border-[#0B4A1E] disabled:bg-[#F3F6F3] disabled:text-[#6E8573]"
              />
            </div>

            <div className="flex flex-col justify-end gap-2.5 pb-1">
              {type === 'video' && (
                <label className="inline-flex items-center gap-2 text-xs font-medium text-[#233F2A] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={playFullVideo}
                    onChange={(e) => setPlayFullVideo(e.target.checked)}
                    className="accent-[#0B4A1E] w-4 h-4"
                  />
                  <span>Play full video before advancing to next slide</span>
                </label>
              )}
              <label className="inline-flex items-center gap-2 text-xs font-medium text-[#233F2A] cursor-pointer">
                <input
                  type="checkbox"
                  checked={active}
                  onChange={(e) => setActive(e.target.checked)}
                  className="accent-[#0B4A1E] w-4 h-4"
                />
                <span>Include in active showcase &amp; screensaver</span>
              </label>
            </div>
          </div>

          {saving && uploadProgress !== null && (
            <div className="px-4 py-3 rounded-lg bg-[#EEF5EF] border border-[#C7D8C9] space-y-2">
              <div className="flex items-center justify-between text-xs font-semibold text-[#0B4A1E]">
                <span>
                  {capabilities?.hasBlob
                    ? 'Uploading media to Cloud Storage...'
                    : 'Saving media file...'}
                </span>
                <span className="font-mono tabular-nums">{uploadProgress}%</span>
              </div>
              <div className="w-full h-2 bg-white rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#0B4A1E] transition-all duration-200"
                  style={{ width: `${uploadProgress}%` }}
                />
              </div>
            </div>
          )}

          {errorMsg && (
            <div className="px-4 py-3 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-xs font-medium text-[#991B1B]">
              {errorMsg}
            </div>
          )}

          <div className="pt-4 border-t border-[#E5EEE6] flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={handleCloseModal}
              className="px-4 py-2 min-h-[40px] text-sm font-medium text-[#35533E] bg-[#F2F6F2] hover:bg-[#E5ECE6] rounded-lg transition-colors cursor-pointer"
            >
              {saving ? 'Cancel Upload' : 'Cancel'}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 min-h-[40px] text-sm font-semibold text-white bg-[#0B4A1E] hover:bg-[#083816] disabled:opacity-50 rounded-lg transition-colors cursor-pointer"
            >
              {saving
                ? uploadProgress !== null
                  ? `Uploading ${uploadProgress}%...`
                  : 'Saving...'
                : editingPromo
                ? 'Save Changes'
                : 'Add to Playlist'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
