import React, { useState, useEffect, useCallback, useRef } from "react";
import { Link } from "react-router-dom";
import { toast } from "react-hot-toast";
import {
  FaSearch,
  FaEdit,
  FaTrash,
  FaExternalLinkAlt,
  FaFilePdf,
  FaDownload,
  FaPaperPlane,
} from "react-icons/fa";
import { getCourses, getCategoriesForForm, uploadCourseImage } from "../../../api/courseApi";
import api from "../../../api/axios";
import SendCoursePdfModal from "./SendCoursePdfModal";

const CoursesList = () => {
  const [courses, setCourses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [categories, setCategories] = useState([]);
  const [selectedCategory, setSelectedCategory] = useState("");
  const [showHomeFilter, setShowHomeFilter] = useState("all");

  // Search States
  const [searchTerm, setSearchTerm] = useState("");
  const [debouncedSearchTerm, setDebouncedSearchTerm] = useState("");
  const searchTimerRef = useRef(null); // Use ref for timer to avoid re-renders

  const [generatingPdf, setGeneratingPdf] = useState(null);
  const [deletingPdf, setDeletingPdf] = useState(null);
  const [showSendPdfModal, setShowSendPdfModal] = useState(false);
  const [selectedCourse, setSelectedCourse] = useState(null);
  const [togglingStatus, setTogglingStatus] = useState(null);
  const [previewBrochure, setPreviewBrochure] = useState(null);
  const [uploadingBrochureId, setUploadingBrochureId] = useState(null);

  const handleUploadBrochure = async (course, file) => {
    if (!file) return;
    try {
      setUploadingBrochureId(course._id);
      const formData = new FormData();
      formData.append("image", file);
      const uploadRes = await uploadCourseImage(formData);
      const uploadedUrl =
        uploadRes?.location ||
        uploadRes?.fullUrl ||
        uploadRes?.url ||
        uploadRes?.data?.url ||
        uploadRes?.filePath ||
        uploadRes?.data?.filePath;

      if (!uploadedUrl) {
        toast.error("Failed to get uploaded brochure URL");
        return;
      }

      await api.patch(`/courses/${course._id}/brochure`, { brochureUrl: uploadedUrl });
      setCourses((prev) =>
        prev.map((c) =>
          c._id === course._id ? { ...c, brochureUrl: uploadedUrl } : c,
        ),
      );
      toast.success("Brochure uploaded successfully");
    } catch (error) {
      console.error("Error uploading brochure:", error);
      toast.error("Failed to upload brochure");
    } finally {
      setUploadingBrochureId(null);
    }
  };

  const handleRemoveBrochure = async (course) => {
    if (!window.confirm(`Remove brochure from "${course.title}"?`)) return;
    try {
      setUploadingBrochureId(course._id);
      await api.patch(`/courses/${course._id}/brochure`, { brochureUrl: "" });
      setCourses((prev) =>
        prev.map((c) =>
          c._id === course._id ? { ...c, brochureUrl: "" } : c,
        ),
      );
      toast.success("Brochure removed");
    } catch (error) {
      console.error("Error removing brochure:", error);
      toast.error("Failed to remove brochure");
    } finally {
      setUploadingBrochureId(null);
    }
  };

  const [pdfUrls, setPdfUrls] = useState(() => {
    const saved = localStorage.getItem("pdfUrls");
    return saved ? JSON.parse(saved) : {};
  });

  // 1. Improved Debounce Logic
  useEffect(() => {
    // Clear existing timer
    if (searchTimerRef.current) clearTimeout(searchTimerRef.current);

    // Set new timer
    searchTimerRef.current = setTimeout(() => {
      setDebouncedSearchTerm(searchTerm);
    }, 500);

    return () => clearTimeout(searchTimerRef.current);
  }, [searchTerm]);

  // 2. Fetch Logic
  const fetchCourses = useCallback(async () => {
    try {
      setLoading(true);
      const params = {
        category: selectedCategory || undefined,
        search: debouncedSearchTerm || undefined,
        showOnHome:
          showHomeFilter !== "all"
            ? showHomeFilter === "yes"
              ? "true"
              : "false"
            : undefined,
        all: "true",
      };

      Object.keys(params).forEach(
        (key) => params[key] === undefined && delete params[key],
      );
      const response = await getCourses(
        new URLSearchParams(params).toString(),
        true,
      );

      let data = Array.isArray(response) ? response : response?.data || [];
      if (!Array.isArray(data)) data = Object.values(data);
      setCourses(data);
    } catch (error) {
      toast.error("Failed to load courses");
    } finally {
      setLoading(false);
    }
  }, [selectedCategory, debouncedSearchTerm, showHomeFilter]);

  useEffect(() => {
    const loadCategories = async () => {
      const data = await getCategoriesForForm();
      setCategories(data);
    };
    loadCategories();
  }, []);

  useEffect(() => {
    fetchCourses();
  }, [fetchCourses]);

  useEffect(() => {
    localStorage.setItem("pdfUrls", JSON.stringify(pdfUrls));
  }, [pdfUrls]);

  // UI Handlers
  const handleGeneratePdf = async (course) => {
    try {
      setGeneratingPdf(course._id);
      const { data } = await api.post(`/courses/${course._id}/generate-pdf`);
      setPdfUrls((prev) => ({
        ...prev,
        [course._id]: { url: data.fileUrl, filename: data.filename },
      }));
      toast.success("PDF Generated");
    } catch (error) {
      toast.error("Generation failed");
    } finally {
      setGeneratingPdf(null);
    }
  };

  const handleDeletePdf = async (course) => {
    if (!window.confirm("Delete this PDF?")) return;
    try {
      setDeletingPdf(course._id);
      await api.delete(`/courses/${course._id}/pdf`, {
        data: { fileUrl: pdfUrls[course._id]?.url },
      });
      setPdfUrls((prev) => {
        const next = { ...prev };
        delete next[course._id];
        return next;
      });
      toast.success("PDF Deleted");
    } catch (error) {
      toast.error("Delete failed");
    } finally {
      setDeletingPdf(null);
    }
  };

  const handleTogglePublishStatus = async (course) => {
    const newStatus = !course.isPublished;
    const action = newStatus ? "publish" : "unpublish";

    try {
      setTogglingStatus(course._id);
      await api.patch(`/courses/${course._id}/publish`, {
        isPublished: newStatus,
      });

      // Update local state
      setCourses(
        courses.map((c) =>
          c._id === course._id ? { ...c, isPublished: newStatus } : c,
        ),
      );

      toast.success(
        `Course ${newStatus ? "published" : "unpublished"} successfully`,
      );
    } catch (error) {
      toast.error(`Failed to ${action} course`);
    } finally {
      setTogglingStatus(null);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-4 gap-3">
        <div>
          <h1 className="text-lg font-bold text-gray-900">Courses List</h1>
          <p className="text-[11px] text-gray-500 uppercase tracking-wider">
            Manage your content
          </p>
        </div>
        <Link
          to="new"
          className="bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-1.5 rounded text-sm font-semibold transition shadow-sm"
        >
          + Add New
        </Link>
      </div>

      {/* Filter Bar */}
      <div className="bg-white p-2.5 rounded-md border border-gray-200 grid grid-cols-1 md:grid-cols-3 gap-4 mb-4 shadow-sm">
        <div className="">
          <label className="text-[10px] font-bold text-gray-800 uppercase ml-1">
            Search Database
          </label>
          <div className="relative mt-0.5">
            <FaSearch className="absolute left-2.5 top-2.5 text-gray-400 text-[10px]" />
            <input
              className="w-full pl-8 pr-3 py-1.5 text-sm border border-gray-200 rounded focus:border-indigo-400 outline-none transition-all"
              placeholder="Search by title or level..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              onBlur={() => setDebouncedSearchTerm(searchTerm)} // Immediate search on blur
            />
          </div>
        </div>

        <div className="">
          <label className="text-[10px] font-bold text-gray-800 uppercase ml-1">
            Category
          </label>
          <select
            className="w-full mt-0.5 py-1.5 px-2 text-sm border border-gray-200 rounded outline-none text-gray-800 bg-gray-200 focus:bg-white"
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
          >
            <option value="">All Categories</option>
            {categories.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
        </div>

        <div className="">
          <label className="text-[10px] font-bold text-gray-800 uppercase ml-1">
            Home Feed
          </label>
          <select
            className="w-full mt-0.5 py-1.5 px-2 text-sm border border-gray-200 rounded outline-none text-gray-800 bg-gray-200"
            value={showHomeFilter}
            onChange={(e) => setShowHomeFilter(e.target.value)}
          >
            <option value="all">All</option>
            <option value="yes">Visible</option>
            <option value="no">Hidden</option>
          </select>
        </div>
      </div>

      {/* Main Table */}
      <div className="border border-gray-200 rounded-md bg-white shadow-sm overflow-hidden">
        {loading ? (
          <div className="h-32 flex items-center justify-center">
            <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-indigo-600"></div>
          </div>
        ) : (
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-4 py-2 text-left text-[10px] font-bold text-gray-400 uppercase">
                  Course Info
                </th>
                <th className="px-3 py-2 text-left text-[10px] font-bold text-gray-400 uppercase">
                  Category
                </th>
                <th className="px-3 py-2 text-left text-[10px] font-bold text-gray-400 uppercase">
                  Price
                </th>
                <th className="px-3 py-2 text-left text-[10px] font-bold text-gray-400 uppercase">
                  Status
                </th>
                <th className="px-3 py-2 text-left text-[10px] font-bold text-gray-400 uppercase">
                  Brochure
                </th>
                <th className="px-4 py-2 text-right text-[10px] font-bold text-gray-400 uppercase">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {courses.length === 0 ? (
                <tr>
                  <td
                    colSpan="5"
                    className="py-10 text-center text-xs text-gray-400 uppercase tracking-widest"
                  >
                    No matching results
                  </td>
                </tr>
              ) : (
                courses.map((course) => (
                  <tr
                    key={course._id}
                    className="hover:bg-indigo-50/30 transition-colors"
                  >
                    <td className="px-4 py-2 whitespace-nowrap">
                      <div className="text-sm font-semibold text-gray-800">
                        {course.title}
                      </div>
                      <div className="text-[10px] text-gray-400 font-medium truncate">
                        /course/{course.slug || course._id}
                      </div>
                    </td>
                    <td className="px-3 py-2 text-xs text-gray-600">
                      {course.category?.name || "—"}
                    </td>
                    <td className="px-3 py-2 text-xs font-mono text-gray-700">
                      ₹{course.price?.toLocaleString()}
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      <button
                        onClick={() => handleTogglePublishStatus(course)}
                        disabled={togglingStatus === course._id}
                        className={`px-2 py-0.5 rounded-sm text-[9px] font-bold uppercase tracking-tighter cursor-pointer transition-all hover:opacity-80 disabled:opacity-50 disabled:cursor-not-allowed ${
                          course.isPublished
                            ? "bg-green-100 text-green-700 border border-green-200"
                            : "bg-orange-100 text-orange-700 border border-orange-200"
                        }`}
                      >
                        {togglingStatus === course._id ? (
                          <span className="flex items-center gap-1">
                            <div className="h-2 w-2 animate-spin border-2 border-current border-t-transparent rounded-full" />
                            Updating...
                          </span>
                        ) : course.isPublished ? (
                          "Published"
                        ) : (
                          "Draft"
                        )}
                      </button>
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      {course.brochureUrl ? (
                        <div className="group inline-flex items-center gap-1.5">
                          <button
                            onClick={() => {
                              const rawUrl = course.brochureUrl;
                              const baseUrl =
                                import.meta.env.VITE_API_BASE_URL?.replace(/\/api\/?$/, "") ||
                                "https://www.inxyme.com";
                              const fullUrl = /^https?:\/\//i.test(rawUrl)
                                ? rawUrl
                                : `${baseUrl}${rawUrl.startsWith("/") ? "" : "/"}${rawUrl}`;
                              setPreviewBrochure({
                                title: course.title,
                                url: fullUrl,
                              });
                            }}
                            className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200 hover:bg-indigo-100 transition-colors"
                          >
                            Open
                          </button>
                          <button
                            onClick={() => handleRemoveBrochure(course)}
                            disabled={uploadingBrochureId === course._id}
                            title="Delete Brochure"
                            className="opacity-0 group-hover:opacity-100 p-1 text-red-500 hover:text-red-700 hover:bg-red-50 rounded transition-opacity"
                          >
                            <FaTrash size={11} />
                          </button>
                        </div>
                      ) : (
                        <label className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 cursor-pointer transition-colors">
                          {uploadingBrochureId === course._id ? "Uploading..." : "+ Add"}
                          <input
                            type="file"
                            accept=".pdf,application/pdf"
                            className="hidden"
                            disabled={uploadingBrochureId === course._id}
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (file) handleUploadBrochure(course, file);
                              e.target.value = "";
                            }}
                          />
                        </label>
                      )}
                    </td>
                    <td className="px-4 py-2 text-right whitespace-nowrap">
                      <div className="flex items-center justify-end space-x-1">
                        <a
                          href={`https://www.inxyme.com/course/${course.slug || course._id}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="p-1.5 text-teal-600 hover:bg-white border border-transparent hover:border-teal-100 rounded shadow-sm"
                          title="View Live Course"
                        >
                          <FaExternalLinkAlt size={11} />
                        </a>
                        <Link
                          to={`/admin/courses/${course._id}/edit`}
                          className="p-1.5 text-blue-500 hover:bg-white border border-transparent hover:border-blue-100 rounded shadow-sm"
                          title="Edit"
                        >
                          <FaEdit size={12} />
                        </Link>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        )}
      </div>

      {selectedCourse && (
        <SendCoursePdfModal
          course={selectedCourse}
          isOpen={showSendPdfModal}
          onClose={() => {
            setShowSendPdfModal(false);
            setSelectedCourse(null);
          }}
          onSuccess={fetchCourses}
        />
      )}
      {previewBrochure && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-4xl h-[85vh] flex flex-col overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 border-b border-gray-200">
              <h3 className="text-sm font-bold text-gray-800 truncate pr-4">
                Brochure: {previewBrochure.title}
              </h3>
              <div className="flex items-center gap-2">
                <a
                  href={previewBrochure.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1 text-xs font-medium text-indigo-600 border border-indigo-200 rounded hover:bg-indigo-50"
                >
                  Open in New Tab
                </a>
                <button
                  onClick={() => setPreviewBrochure(null)}
                  className="px-3 py-1 text-xs font-medium text-gray-600 border border-gray-200 rounded hover:bg-gray-100"
                >
                  Close
                </button>
              </div>
            </div>
            <iframe
              src={previewBrochure.url}
              title={`Brochure - ${previewBrochure.title}`}
              className="w-full flex-1 border-0"
            />
          </div>
        </div>
      )}
    </div>
  );
};

export default CoursesList;
