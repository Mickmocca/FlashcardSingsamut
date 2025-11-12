"use client";

import { useCallback, useState } from "react";
import { useDropzone } from "react-dropzone";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Upload, FileText, X, Sparkles, Type } from "lucide-react";
import { cn } from "@/lib/utils";
import { motion, AnimatePresence } from "framer-motion";

interface UploadedFile {
  file: File;
  id: string;
}

export function DocumentUpload() {
  const [uploadedFiles, setUploadedFiles] = useState<UploadedFile[]>([]);
  const [keywords, setKeywords] = useState("");
  const [isProcessing, setIsProcessing] = useState(false);

  const onDrop = useCallback((acceptedFiles: File[]) => {
    const newFiles = acceptedFiles.map((file) => ({
      file,
      id: Math.random().toString(36).substr(2, 9),
    }));
    setUploadedFiles((prev) => [...prev, ...newFiles]);
  }, []);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: {
      "text/plain": [".txt"],
      "application/pdf": [".pdf"],
      "application/msword": [".doc"],
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document": [".docx"],
      "text/markdown": [".md"],
    },
    multiple: true,
  });

  const removeFile = (id: string) => {
    setUploadedFiles((prev) => prev.filter((f) => f.id !== id));
  };

  /* ---------------- Flashcards ---------------- */

  // small helpers
  function writeJson(key: string, value: any) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch {}
  }

  function saveBothKeys(raw: any[]) {
    // normalize with ids for the QA viewer
    const withIds = (raw || []).map((f, i) => ({
      id: String(i + 1),
      question: f?.question ?? "",
      answer:   f?.answer ?? "",
      distractors: Array.isArray(f?.distractors) ? f.distractors : [],
      imageKeywords: typeof f?.imageKeywords === "string" ? f.imageKeywords : null,
    }));

    // Flashcards page reads this key first
    writeJson("generatedQaFlashcards", withIds);

    // Older MCQ / other pages may read this one
    writeJson(
      "generatedFlashcards",
      withIds.map(({ id, question, answer, distractors }) => ({
        id, question, answer, distractors,
      }))
    );
  }

  const handleCreateFlashcards = async (dest: "/flashcards" | "/multiple-choice") => {
    if (isProcessing) return; // prevent double click
    if (uploadedFiles.length === 0 && !keywords.trim()) return;

    setIsProcessing(true);
    try {
      const allFlashcards: any[] = [];

      if (uploadedFiles.length > 0) {
        // one request per uploaded file
        for (const uploadedFile of uploadedFiles) {
          const formData = new FormData();
          formData.append("file", uploadedFile.file);
          formData.append("count", "12");
          formData.append("language", "en");

          const resp = await fetch("/api/gemini", { method: "POST", body: formData });
          const payload = await resp.json().catch(() => ({}));
          if (!resp.ok) throw new Error(payload.error || "Gemini error");
          allFlashcards.push(...(payload.flashcards ?? []));
        }
      } else {
        // keywords only
        const resp = await fetch("/api/gemini", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text: keywords.trim(), count: 12, language: "en" }),
        });
        const payload = await resp.json().catch(() => ({}));
        if (!resp.ok) throw new Error(payload.error || "Gemini error");
        allFlashcards.push(...(payload.flashcards ?? []));
      }

      // Save in both shapes/keys so any consumer can load them
      saveBothKeys(allFlashcards);

      // single, intentional redirect
      window.location.href = dest;
    } catch (error: any) {
      console.error("Error creating flashcards:", error);
      alert(error?.message || "Failed to create flashcards. Please try again.");
    } finally {
      setIsProcessing(false);
    }
  };


  /* ---------------- Word Guess ---------------- */
  const handleCreateWordGame = async () => {
    if (isProcessing) return;
    if (uploadedFiles.length === 0 && !keywords.trim()) return;

    setIsProcessing(true);
    try {
      const allItems: any[] = [];

      if (uploadedFiles.length > 0) {
        for (const uploadedFile of uploadedFiles) {
          const formData = new FormData();
          formData.append("file", uploadedFile.file);
          formData.append("count", "8");
          formData.append("language", "en");

          const resp = await fetch("/api/gemini/wordguess", { method: "POST", body: formData });
          const payload = await resp.json().catch(() => ({}));
          if (!resp.ok) throw new Error(payload.error || "Gemini error");
          allItems.push(...(payload.items ?? []));
        }
      } else {
        const resp = await fetch("/api/gemini/wordguess", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text: keywords.trim(), count: 8, language: "en" }),
        });
        const payload = await resp.json().catch(() => ({}));
        if (!resp.ok) throw new Error(payload.error || "Gemini error");
        allItems.push(...(payload.items ?? []));
      }

      // 🔑 version stamp so the game page knows this is a fresh set
      const ver = String(Date.now());
      localStorage.setItem("generatedWordGame", JSON.stringify(allItems));
      localStorage.setItem("wordGameVersion", ver);

      // pass the version in the URL to bust any stale read
      window.location.href = `/guessing-word?ver=${ver}`;
    } catch (error: any) {
      console.error("Error creating word game:", error);
      alert(error?.message || "Failed to create word game. Please try again.");
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="flex flex-col items-center gap-8 w-full max-w-2xl mx-auto">
      {/* Upload Area */}
      <Card className="w-full bg-black/20 backdrop-blur-md border-white/20">
        <CardContent className="p-8">
          <div
            {...getRootProps()}
            className={cn(
              "border-2 border-dashed rounded-lg p-8 text-center cursor-pointer transition-colors",
              isDragActive ? "border-blue-400 bg-blue-400/10" : "border-white/30 hover:border-white/50"
            )}
          >
            <input {...getInputProps()} />
            <Upload className="w-12 h-12 mx-auto mb-4 text-white" />
            <h3 className="text-xl font-semibold text-white mb-2">Upload Your Documents</h3>
            <p className="text-white/90 mb-4">Drag and drop your files here, or click to browse</p>
            <p className="text-sm text-white/80">Supports PDF, DOC, DOCX, TXT, and MD files</p>
          </div>
        </CardContent>
      </Card>

      {/* Keyword Input */}
      <Card className="w-full bg-black/60 backdrop-blur-md border-white/20">
        <CardContent className="p-6">
          <div className="flex items-center gap-3 mb-4">
            <Type className="w-6 h-6 text-blue-400" />
            <h3 className="text-lg font-semibold text-white">Or Enter Keywords</h3>
          </div>
          <Input
            placeholder="Enter keywords (e.g., photosynthesis, WWII, calculus)"
            value={keywords}
            onChange={(e) => setKeywords(e.target.value)}
            className="bg-black/30 border-white/30 text-white placeholder:text-white/60 focus:border-blue-400"
          />
          <p className="text-sm text-white mt-2 p-2 rounded bg-black/70">
            Generate flashcards or word games from topics/keywords
          </p>
        </CardContent>
      </Card>

      {/* Uploaded Files */}
      <AnimatePresence>
        {uploadedFiles.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="w-full space-y-3"
          >
            <h4 className="text-lg font-semibold text-white">Uploaded Files</h4>
            {uploadedFiles.map((uploadedFile) => (
              <motion.div
                key={uploadedFile.id}
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 20 }}
                className="flex items-center justify-between p-4 bg-black/20 backdrop-blur-md rounded-lg border border-white/20"
              >
                <div className="flex items-center gap-3">
                  <FileText className="w-5 h-5 text-blue-400" />
                  <span className="text-white font-medium">{uploadedFile.file.name}</span>
                  <span className="text-white/70 text-sm">
                    ({(uploadedFile.file.size / 1024).toFixed(1)} KB)
                  </span>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => removeFile(uploadedFile.id)}
                  className="text-white hover:text-white hover:bg-black/30"
                >
                  <X className="w-4 h-4" />
                </Button>
              </motion.div>
            ))}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Action Buttons */}
      {(uploadedFiles.length > 0 || keywords.trim()) && (
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex flex-col sm:flex-row gap-4 w-full"
        >
            {/* Multiple Choice (MCQ) */}
            <Button
              onClick={() => handleCreateFlashcards("/multiple-choice")}
              disabled={isProcessing}
              className="flex-1 bg-gradient-to-r from-green-500 to-emerald-600 hover:from-green-600 hover:to-emerald-700 text-white border-0"
            >
              <Sparkles className="w-4 h-4 mr-2" />
              {isProcessing ? "Processing..." : "Create Multiple Choice"}
            </Button>

            {/* Flashcards (flip cards) */}
            <Button
              onClick={() => handleCreateFlashcards("/flashcards")}
              disabled={isProcessing}
              className="flex-1 bg-gradient-to-r from-blue-500 to-purple-600 hover:from-blue-600 hover:to-purple-700 text-white border-0"
            >
              <Sparkles className="w-4 h-4 mr-2" />
              {isProcessing ? "Processing..." : "Create Flashcards"}
            </Button>

            {/* Guessing Word Game (unchanged) */}
            <Button
              onClick={handleCreateWordGame}
              disabled={isProcessing}
              variant="outline"
              className="flex-1 bg-black/20 border-white/30 text-white hover:bg-black/30"
            >
              <Sparkles className="w-4 h-4 mr-2" />
              {isProcessing ? "Processing..." : "Create Word Game"}
            </Button>
          </motion.div>
        )}

    </div>
  );
}
