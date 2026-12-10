"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { api } from "@/lib/api";
import { apiUpload } from "@/lib/api";
import { useToast } from "@/components/ui/Toast";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Skeleton } from "@/components/ui/Skeleton";
import { Modal, ConfirmModal } from "@/components/ui/Modal";
import { cn } from "@/lib/utils";

interface KnowledgeDocument {
  id: number;
  title: string;
  source_type: string;
  created_at: string;
  chunk_count: number;
}

interface SearchHit {
  title: string;
  content: string;
  similarity: number;
  source_type: string;
}

interface UploadItem {
  file: File;
  status: "pending" | "uploading" | "completed" | "error";
  error?: string;
}

const MAX_BYTES = 10 * 1024 * 1024;
const ALLOWED = [".pdf", ".txt", ".docx"];

function validateFile(file: File): string | null {
  const ext = file.name.slice(file.name.lastIndexOf(".")).toLowerCase();
  if (!ALLOWED.includes(ext)) return `Unsupported type ${ext}. Use PDF, TXT or DOCX.`;
  if (file.size === 0) return "File is empty.";
  if (file.size > MAX_BYTES) return "File exceeds the 10MB limit.";
  return null;
}

export default function KnowledgeBasePage() {
  const { toast } = useToast();
  const [documents, setDocuments] = useState<KnowledgeDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [uploadItems, setUploadItems] = useState<UploadItem[]>([]);
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [deleteConfirm, setDeleteConfirm] = useState<{ id: number; title: string } | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchHits, setSearchHits] = useState<SearchHit[] | null>(null);
  const [searching, setSearching] = useState(false);
  const modalInputRef = useRef<HTMLInputElement>(null);

  const loadDocuments = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      setDocuments(await api.get<KnowledgeDocument[]>("/knowledge/"));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load documents");
      toast({ title: "Error", description: "Failed to load documents", variant: "danger" });
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadDocuments();
  }, [loadDocuments]);

  const uploadFiles = useCallback(async (files: File[]) => {
    const valid: File[] = [];
    for (const f of files) {
      const problem = validateFile(f);
      if (problem) toast({ title: "File rejected", description: `${f.name}: ${problem}`, variant: "danger" });
      else valid.push(f);
    }
    if (valid.length === 0) return;
    setIsUploading(true);
    setUploadItems(valid.map((file) => ({ file, status: "pending" as const })));
    try {
      for (const file of valid) {
        setUploadItems((prev) => prev.map((p) => (p.file === file ? { ...p, status: "uploading" } : p)));
        try {
          const fd = new FormData();
          fd.append("file", file);
          await apiUpload<KnowledgeDocument>("/knowledge/upload", fd);
          setUploadItems((prev) => prev.map((p) => (p.file === file ? { ...p, status: "completed" } : p)));
          toast({ title: "Success", description: `${file.name} uploaded and indexed`, variant: "success" });
        } catch (e) {
          setUploadItems((prev) => prev.map((p) => (p.file === file ? { ...p, status: "error", error: e instanceof Error ? e.message : "Upload failed" } : p)));
          toast({ title: "Upload failed", description: file.name, variant: "danger" });
        }
      }
      await loadDocuments();
    } finally {
      setIsUploading(false);
    }
  }, [toast, loadDocuments]);

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    void uploadFiles(Array.from(e.dataTransfer.files));
  };

  const confirmDelete = async () => {
    if (!deleteConfirm) return;
    setDeleting(true);
    try {
      await api.delete(`/knowledge/${deleteConfirm.id}`);
      toast({ title: "Deleted", description: `${deleteConfirm.title} has been removed`, variant: "success" });
      setDeleteConfirm(null);
      await loadDocuments();
    } catch {
      toast({ title: "Error", description: "Failed to delete document", variant: "danger" });
    } finally {
      setDeleting(false);
    }
  };

  const runSearch = async () => {
    const q = searchQuery.trim();
    if (!q) { setSearchHits(null); return; }
    setSearching(true);
    try {
      const res = await api.post<{ results: SearchHit[] }>("/knowledge/search", { query: q, top_k: 5 });
      setSearchHits(res.results);
    } catch {
      toast({ title: "Error", description: "Search failed", variant: "danger" });
      setSearchHits([]);
    } finally {
      setSearching(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Knowledge Base</h1>
          <p className="text-muted-foreground text-sm mt-1">
            Upload documentation, FAQs, and procedures to ground AI responses in real company data
          </p>
        </div>
        <Button onClick={() => setShowUploadModal(true)} disabled={isUploading}>Upload Document</Button>
      </div>

      {error && <div className="rounded-lg bg-danger/10 border border-danger/30 p-4 text-danger" role="alert">{error}</div>}

      <Card>
        <CardHeader><CardTitle>Search</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <div className="flex gap-3">
            <div className="flex-1">
              <Input label="Search knowledge" placeholder="e.g. payment failed" value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") void runSearch(); }} />
            </div>
            <div className="self-end"><Button onClick={() => void runSearch()} loading={searching}>Search</Button></div>
          </div>
          {searchHits !== null && (
            searchHits.length === 0 ? (
              <p className="text-sm text-muted-foreground">No matching documents for “{searchQuery}”.</p>
            ) : (
              <ul className="space-y-3">
                {searchHits.map((hit, i) => (
                  <li key={i} className="rounded-lg border border-border p-3">
                    <div className="flex items-center justify-between gap-3">
                      <span className="font-medium text-foreground truncate">{hit.title}</span>
                      <Badge variant="outline">{Math.round(hit.similarity * 100)}%</Badge>
                    </div>
                    <p className="mt-1 text-sm text-muted-foreground line-clamp-3">{hit.content}</p>
                  </li>
                ))}
              </ul>
            )
          )}
        </CardContent>
      </Card>

      {uploadItems.length > 0 && (
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle>Uploads</CardTitle>
              <Button variant="ghost" size="sm" onClick={() => setUploadItems([])}>Dismiss</Button>
            </div>
          </CardHeader>
          <CardContent>
            <ul className="space-y-2">
              {uploadItems.map((item) => (
                <li key={item.file.name} className="flex items-center justify-between text-sm">
                  <span className="font-medium truncate max-w-md">{item.file.name}</span>
                  <span className={cn("text-muted-foreground",
                    item.status === "completed" && "text-success",
                    item.status === "error" && "text-danger")}>
                    {item.status === "uploading" ? "Uploading…" : item.status === "completed" ? "Indexed" : item.status === "error" ? (item.error || "Failed") : "Pending"}
                  </span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      <div
        className="border-2 border-dashed rounded-lg p-8 text-center transition-colors border-border bg-card hover:border-primary/50"
        onDragOver={(e) => e.preventDefault()}
        onDrop={handleDrop}
      >
        <p className="text-lg font-medium text-foreground mb-1">Drop PDF, TXT, or DOCX files here</p>
        <p className="text-sm text-muted-foreground">Max 10MB per file. Files are chunked and embedded automatically.</p>
      </div>

      <Card>
        <CardHeader><CardTitle>Documents ({documents.length})</CardTitle></CardHeader>
        <CardContent>
          {loading ? (
            <div className="space-y-3">{[...Array(4)].map((_, i) => <Skeleton key={i} className="h-12 w-full" />)}</div>
          ) : documents.length === 0 ? (
            <div className="text-center py-12">
              <h3 className="text-lg font-semibold text-foreground mb-2">No documents yet</h3>
              <p className="text-muted-foreground mb-4">Upload your first document to ground AI responses.</p>
              <Button onClick={() => setShowUploadModal(true)}>Upload Document</Button>
            </div>
          ) : (
            <div className="rounded-lg border border-border overflow-hidden overflow-x-auto">
              <table className="min-w-full divide-y divide-border text-sm">
                <thead className="bg-muted/50">
                  <tr>
                    <th className="px-6 py-3 text-left font-medium text-muted-foreground">Document</th>
                    <th className="px-6 py-3 text-left font-medium text-muted-foreground">Type</th>
                    <th className="px-6 py-3 text-left font-medium text-muted-foreground">Chunks</th>
                    <th className="px-6 py-3 text-left font-medium text-muted-foreground">Created</th>
                    <th className="px-6 py-3 text-right font-medium text-muted-foreground">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {documents.map((doc) => (
                    <tr key={doc.id} className="hover:bg-muted/50">
                      <td className="px-6 py-4 font-medium text-foreground">{doc.title}</td>
                      <td className="px-6 py-4 text-muted-foreground">{doc.source_type}</td>
                      <td className="px-6 py-4 text-muted-foreground">{doc.chunk_count}</td>
                      <td className="px-6 py-4 text-muted-foreground">
                        {new Date(doc.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
                      </td>
                      <td className="px-6 py-4 text-right">
                        <Button variant="ghost" size="sm" className="text-danger hover:bg-danger/10"
                          onClick={() => setDeleteConfirm({ id: doc.id, title: doc.title })}>Delete</Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <Modal isOpen={showUploadModal} onClose={() => { setShowUploadModal(false); setSelectedFiles([]); }}
        title="Upload documents" description="PDF, TXT or DOCX — up to 10MB each.">
        <div className="space-y-4">
          <input ref={modalInputRef} type="file" multiple accept=".pdf,.txt,.docx" className="hidden"
            onChange={(e) => setSelectedFiles(e.target.files ? Array.from(e.target.files) : [])} />
          <Button variant="outline" className="w-full" onClick={() => modalInputRef.current?.click()}>
            {selectedFiles.length > 0 ? `${selectedFiles.length} file(s) selected — change` : "Choose files"}
          </Button>
          {selectedFiles.length > 0 && (
            <ul className="text-sm text-muted-foreground space-y-1">
              {selectedFiles.map((f) => <li key={f.name}>{f.name} ({Math.round(f.size / 1024)} KB)</li>)}
            </ul>
          )}
          <div className="flex justify-end gap-3">
            <Button variant="ghost" onClick={() => setShowUploadModal(false)}>Cancel</Button>
            <Button disabled={selectedFiles.length === 0 || isUploading} loading={isUploading}
              onClick={async () => { await uploadFiles(selectedFiles); setSelectedFiles([]); setShowUploadModal(false); }}>
              Upload &amp; index
            </Button>
          </div>
        </div>
      </Modal>

      <ConfirmModal
        isOpen={deleteConfirm !== null}
        onClose={() => setDeleteConfirm(null)}
        onConfirm={() => void confirmDelete()}
        title="Delete document?"
        message={deleteConfirm ? `“${deleteConfirm.title}” and its ${documents.find((d) => d.id === deleteConfirm.id)?.chunk_count ?? 0} indexed chunks will be permanently removed.` : ""}
        confirmText="Delete"
        variant="danger"
        loading={deleting}
      />
    </div>
  );
}
