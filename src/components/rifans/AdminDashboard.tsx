import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import rifansLogo from '@/assets/rifans-logo.png';
import rifansStampImg from '@/assets/rifans-stamp.png';
import { useAuth } from '../../contexts/AuthContext';
import { useIsMobile } from '../../hooks/use-mobile';
import { 
  X, LayoutDashboard, FileText, Users, CheckCircle, Clock, AlertCircle, 
  Download, Search, Filter, Bell, RefreshCw, PenTool, 
  IdCard, ChevronRight, ChevronLeft, MoreVertical, Trash2, Eye, 
  FileCheck, FileClock, History, UserCheck, UserPlus, TrendingUp,
  ArrowUpRight, ArrowDownRight, Calendar, Mail, Phone, MapPin,
  CreditCard, Briefcase, Hash, Menu, Printer, MessageCircle, Star, ScrollText,
  LogOut, Home, MoreHorizontal, FolderOpen, ChevronDown, FileSpreadsheet,
  Lock, SlidersHorizontal, ShieldCheck, Settings
} from 'lucide-react';
import { AdminPaymentRequests } from './PaymentRequests';
import ChatPage from './ChatPage';
import ContractPage from './ContractPage';
import OpenRequestBuilder from './OpenRequestBuilder';
import WaiveAndReschedulingManagement from './WaiveAndReschedulingManagement';
import { Button, Card } from './Shared';
import { motion, AnimatePresence } from 'motion/react';
import { SubmissionHistory, Notification, Contract, UserProfile } from '../../types';
import { safeStringify, safeParse } from '../../utils/safeJson';
import { isSupabaseClientConfigured, supabase } from '@/integrations/supabase/client';
import GuestWaiverRequests from './GuestWaiverRequests';
import { getAdminSubmissions, getAdminUsers, getAdminNotifications, getAdminContracts, updateSubmissionStatus, sendContract as apiSendContract, sendInvoice as apiSendInvoice, getSubmissionHistory as apiGetSubmissionHistory, getAdminInvoices, uploadDocument, sendPromissoryNote as apiSendPromissoryNote, getAdminPromissoryNotes } from '../../lib/api';
import { formatAmount } from '../../lib/formatNumber';
import { adminMarkRead, adminMarkAllRead, adminArchive, subscribeAdminNotifications, formatBadge } from '../../lib/notifications';
import { toPng } from 'html-to-image';

interface AdminDashboardProps {
  onClose: () => void;
}

type DashboardTab = 
  | 'home' 
  | 'clients' 
  | 'all_requests' 
  | 'service_requests' 
  | 'waive_requests' 
  | 'rescheduling_requests' 
  | 'waive_rescheduling_management' 
  | 'contracts' 
  | 'invoices' 
  | 'reviews' 
  | 'employees' 
  | 'permissions' 
  | 'stats' 
  | 'notifications' 
  | 'audit_log' 
  | 'settings' 
  | 'promissory_notes' 
  | 'payments' 
  | 'document_request' 
  | 'open_request' 
  | 'mobile_requests' 
  | 'mobile_documents' 
  | 'mobile_more'
  | 'guest_waivers';

const MOBILE_INLINE_TABS = new Set<DashboardTab>(['home','mobile_requests','clients','mobile_documents','mobile_more']);

type AdminDocumentKind = 'contract' | 'invoice' | 'receipt' | 'authorization' | 'general_invoice';

type AdminDocumentItem = {
  id: string;
  submissionId: string;
  label: string;
  date: string;
  signed: boolean;
  type: AdminDocumentKind;
  amount?: number;
  reason?: string;
};

type GeneratedDocumentPayload = {
  fileName: string;
  emailSubject: string;
  emailBody: string;
  html: string;
};

const escapeHtml = (value: unknown) =>
  String(value ?? '---')
    .split('&').join('&amp;')
    .split('<').join('&lt;')
    .split('>').join('&gt;')
    .split('"').join('&quot;')
    .split("'").join('&#39;');

const getRequestTypeLabel = (type?: string) => {
  switch (type) {
    case 'waive_request':
      return 'طلب إعفاء';
    case 'rescheduling_request':
    case 'scheduling_request':
      return 'طلب جدولة';
    case 'service_request':
      return 'طلب خدمة';
    case 'seized_amounts_request':
      return 'إتاحة النسبة النظامية';
    default:
      return 'طلب خدمة';
  }
};

const getDocumentTypeLabel = (type: AdminDocumentKind) => {
  switch (type) {
    case 'contract':
      return 'عقد العميل';
    case 'invoice':
      return 'فاتورة العميل';
    case 'receipt':
      return 'إفادة استلام الطلب';
    case 'authorization':
      return 'إقرار وتفويض العميل';
    case 'general_invoice':
      return 'فاتورة عامة';
    default:
      return 'مستند';
  }
};

const getSubmissionProducts = (submission: any): any[] => {
  const rawProducts = submission?.data?.products;
  if (Array.isArray(rawProducts)) return rawProducts;
  if (typeof rawProducts === 'string') return safeParse(rawProducts, []);
  return [];
};

const AdminReviewSection: React.FC = () => {
  const [clientName, setClientName] = React.useState('');
  const [rating, setRating] = React.useState(5);
  const [comment, setComment] = React.useState('');
  const [isSending, setIsSending] = React.useState(false);
  const [success, setSuccess] = React.useState(false);
  const handleSubmit = async () => {
    if (!clientName.trim() || !comment.trim()) return;
    setIsSending(true);
    const { supabase } = await import('@/integrations/supabase/client');
    await supabase.from('client_reviews').insert({ client_name: clientName.trim(), rating, comment: comment.trim(), is_published: true });
    setIsSending(false); setSuccess(true); setClientName(''); setComment(''); setRating(5);
    setTimeout(() => setSuccess(false), 3000);
  };
  return (
    <div className="space-y-4" dir="rtl">
      {success && <div className="bg-green-50 dark:bg-green-900/30 border border-green-200 dark:border-green-800 rounded-xl p-3 text-green-700 dark:text-green-300 text-sm text-center font-bold">✅ تم إرسال التقييم بنجاح</div>}
      <div>
        <label className="block text-sm font-bold text-brand dark:text-gray-200 mb-1">اسم العميل</label>
        <input value={clientName} onChange={e => setClientName(e.target.value)} className="w-full rounded-xl border border-gray-200 dark:border-white/10 bg-white dark:bg-[#12031a] px-3 py-2 text-sm text-brand dark:text-gray-100 outline-none focus:border-gold" placeholder="أدخل اسم العميل" />
      </div>
      <div>
        <label className="block text-sm font-bold text-brand dark:text-gray-200 mb-1">التقييم</label>
        <div className="flex gap-1">{[1,2,3,4,5].map(i => <button key={i} onClick={() => setRating(i)} className="transition-transform hover:scale-110"><Star size={28} className={i <= rating ? 'text-yellow-500 fill-yellow-500' : 'text-gray-300 dark:text-gray-600'} /></button>)}</div>
      </div>
      <div>
        <label className="block text-sm font-bold text-brand dark:text-gray-200 mb-1">التعليق</label>
        <textarea value={comment} onChange={e => setComment(e.target.value)} rows={4} className="w-full rounded-xl border border-gray-200 dark:border-white/10 bg-white dark:bg-[#12031a] px-3 py-2 text-sm text-brand dark:text-gray-100 outline-none focus:border-gold resize-none" placeholder="أدخل تعليق العميل" />
      </div>
      <button onClick={handleSubmit} disabled={isSending || !clientName.trim() || !comment.trim()} className="w-full py-2.5 rounded-xl bg-gold text-brand font-bold text-sm hover:bg-gold/90 transition-all disabled:opacity-50">{isSending ? 'جاري الإرسال...' : 'إرسال التقييم'}</button>
    </div>
  );
};

const PdfBulletList: React.FC<{ items: string[]; className?: string }> = ({ items, className }) => (
  <div className={className} dir="rtl">
    {items.map((item, index) => (
      <div key={`${item}-${index}`} className="flex items-start gap-2 text-right">
        <p className="flex-1">{item}</p>
        <span className="pt-[1px] font-black leading-none text-gold">•</span>
      </div>
    ))}
  </div>
);

const PdfNumberedList: React.FC<{ items: string[]; className?: string }> = ({ items, className }) => (
  <div className={className} dir="rtl">
    {items.map((item, index) => (
      <div key={`${item}-${index}`} className="flex items-start gap-2 text-right">
        <p className="flex-1">{item}</p>
        <span className="min-w-[18px] font-black leading-none text-brand">{index + 1}.</span>
      </div>
    ))}
  </div>
);

const AdminDashboard: React.FC<AdminDashboardProps> = ({ onClose }) => {
  const { user: authUser, logout } = useAuth();
  const isMobile = useIsMobile();
  const [activeTab, setActiveTab] = useState<DashboardTab>('home');
  const [mobileReqFilter, setMobileReqFilter] = useState<'new' | 'processing' | 'signature' | 'completed' | 'stopped'>('new');
  const [mobileDocFilter, setMobileDocFilter] = useState<'all' | 'contracts' | 'invoices' | 'promissory'>('all');
  const [clientFileTab, setClientFileTab] = useState<'profile' | 'requests' | 'contracts' | 'invoices' | 'promissory' | 'chat' | 'activity'>('profile');
  const [clientLastMessage, setClientLastMessage] = useState<{ content: string; created_at: string } | null>(null);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  
  const [submissions, setSubmissions] = useState<any[]>([]);
  const [users, setUsers] = useState<any[]>([]);
  const [notifications, setNotifications] = useState<any[]>([]);
  const [contracts, setContracts] = useState<any[]>([]);
  const [adminInvoices, setAdminInvoices] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [selectedSubmission, setSelectedSubmission] = useState<any>(null);
  const [submissionHistory, setSubmissionHistory] = useState<any[]>([]);
  const [isHistoryLoading, setIsHistoryLoading] = useState(false);
  const [selectedUser, setSelectedUser] = useState<any | null>(null);
  const [selectedContract, setSelectedContract] = useState<any | null>(null);
  const [autoPrint, setAutoPrint] = useState(false);
  const [isConfirmingSendContract, setIsConfirmingSendContract] = useState(false);
  const [isConfirmingSendInvoice, setIsConfirmingSendInvoice] = useState(false);
  const [pendingContractData, setPendingContractData] = useState<{ userId: string, submissionId: string } | null>(null);
  const [pendingInvoiceData, setPendingInvoiceData] = useState<{ userId: string, submissionId: string } | null>(null);
  const [isConfirmingSendPromissory, setIsConfirmingSendPromissory] = useState(false);
  const [pendingPromissoryData, setPendingPromissoryData] = useState<{ userId: string, submissionId: string } | null>(null);
  const [promissoryNotes, setPromissoryNotes] = useState<any[]>([]);
  const [showSuccessMessage, setShowSuccessMessage] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const contractContentRef = useRef<HTMLDivElement>(null);
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [chatTargetUser, setChatTargetUser] = useState<{ id: string; name: string } | null>(null);
  const [unreadChatCount, setUnreadChatCount] = useState(0);
  
  // Document request state
  const [docSelectedClient, setDocSelectedClient] = useState('');
  const [docType, setDocType] = useState<AdminDocumentKind | ''>('');
  const [docEmailTarget, setDocEmailTarget] = useState('');
  const [docEmailAddress, setDocEmailAddress] = useState('');
  const [docEmailDocId, setDocEmailDocId] = useState<string | null>(null);
  const [activeDocAction, setActiveDocAction] = useState<string | null>(null);
  // General invoice (standalone) inputs
  const [generalInvAmount, setGeneralInvAmount] = useState('');
  const [generalInvReason, setGeneralInvReason] = useState('');

  // Open user profile directly from any sub-module
  const handleOpenUserProfile = useCallback((userId?: string, nationalId?: string, customerName?: string, phone?: string) => {
    let found = null;
    if (userId) {
      found = users.find(u => u.id === userId || u.user_id === userId);
    }
    if (!found && nationalId) {
      found = users.find(u => u.national_id === nationalId || u.nationalId === nationalId);
    }
    if (!found && phone) {
      found = users.find(u => u.phone === phone || (u as any).mobile === phone);
    }
    if (!found && customerName) {
      found = users.find(u => u.name?.trim() === customerName.trim());
    }

    if (found) {
      setSelectedUser(found);
    } else {
      // Create synthetic user profile object so admin can view client file seamlessly
      const synthetic = {
        id: userId || `cust-${Date.now()}`,
        name: customerName || 'عميل',
        national_id: nationalId || '',
        phone: phone || '',
        created_at: new Date().toISOString(),
      };
      setSelectedUser(synthetic);
    }
  }, [users]);

  // Employees state
  const [employees, setEmployees] = useState([
    { id: 'emp-1', employeeId: 'EMP-101', name: 'عبدالله السبيعي', role: 'مدير العمليات', email: 'a.subaie@rifans.com.sa', phone: '0501234567', nationalId: '1087654321', joinDate: '2023-01-15', status: 'نشط' },
    { id: 'emp-2', employeeId: 'EMP-102', name: 'سارة القحطاني', role: 'أخصائي معالجة وجدولة', email: 's.qahtani@rifans.com.sa', phone: '0559876543', nationalId: '1098765432', joinDate: '2023-04-10', status: 'نشط' },
    { id: 'emp-3', employeeId: 'EMP-103', name: 'فيصل الشمري', role: 'أخصائي إعفاءات تمويلية', email: 'f.shammary@rifans.com.sa', phone: '0543219876', nationalId: '1076543210', joinDate: '2023-08-01', status: 'نشط' },
    { id: 'emp-4', employeeId: 'EMP-104', name: 'نورة الدوسري', role: 'خدمة عملاء ومتابعة', email: 'n.dosari@rifans.com.sa', phone: '0567891234', nationalId: '1065432109', joinDate: '2024-02-15', status: 'إجازة' }
  ]);
  const [isAddEmployeeOpen, setIsAddEmployeeOpen] = useState(false);
  const [newEmployee, setNewEmployee] = useState({ name: '', role: 'أخصائي معالجة وجدولة', email: '', phone: '', nationalId: '' });

  const [contractsSubTab, setContractsSubTab] = useState<'clients' | 'employees'>('clients');

  // Employee contracts
  const [employeeContracts] = useState([
    { id: 'EC-2024-001', employeeName: 'عبدالله السبيعي', employeeId: 'EMP-101', role: 'مدير العمليات', contractType: 'عقد عمل محدد المدة (سنتين)', startDate: '2023-01-15', endDate: '2025-01-14', status: 'ساري وموثق قوى', salary: '18,500 ر.س' },
    { id: 'EC-2024-002', employeeName: 'سارة القحطاني', employeeId: 'EMP-102', role: 'أخصائي معالجة وجدولة', contractType: 'عقد عمل محدد المدة (سنة)', startDate: '2023-04-10', endDate: '2025-04-09', status: 'ساري وموثق قوى', salary: '12,000 ر.س' },
    { id: 'EC-2024-003', employeeName: 'فيصل الشمري', employeeId: 'EMP-103', role: 'أخصائي إعفاءات تمويلية', contractType: 'عقد عمل محدد المدة (سنة)', startDate: '2023-08-01', endDate: '2025-07-31', status: 'ساري وموثق قوى', salary: '11,500 ر.س' },
    { id: 'EC-2024-004', employeeName: 'نورة الدوسري', employeeId: 'EMP-104', role: 'خدمة عملاء ومتابعة', contractType: 'عقد عمل محدد المدة (سنة)', startDate: '2024-02-15', endDate: '2025-02-14', status: 'ساري وموثق قوى', salary: '8,500 ر.س' }
  ]);

  // Roles & Permissions state
  const [rolesList, setRolesList] = useState([
    {
      id: 'super_admin',
      name: 'مدير عام للنظام',
      desc: 'صلاحيات كاملة وغير مقيدة على كافة أقسام النظام والبيانات والإعدادات المالية',
      userCount: 2,
      permissions: {
        view_clients: true, edit_clients: true, delete_clients: true,
        view_requests: true, edit_requests: true, approve_requests: true,
        view_contracts: true, send_contracts: true,
        view_invoices: true, create_invoices: true,
        manage_staff: true, manage_permissions: true, view_audit: true, manage_settings: true
      }
    },
    {
      id: 'ops_manager',
      name: 'مدير العمليات',
      desc: 'إدارة الطلبات، التدقيق، توزيع المهام، ومتابعة العقود والفواتير',
      userCount: 1,
      permissions: {
        view_clients: true, edit_clients: true, delete_clients: false,
        view_requests: true, edit_requests: true, approve_requests: true,
        view_contracts: true, send_contracts: true,
        view_invoices: true, create_invoices: true,
        manage_staff: true, manage_permissions: false, view_audit: true, manage_settings: false
      }
    },
    {
      id: 'settlement_specialist',
      name: 'أخصائي معالجة وجدولة',
      desc: 'فحص ملفات المديونية والتواصل البنكي وإعداد خطط الجدولة وتحديث حالات المعالجة',
      userCount: 4,
      permissions: {
        view_clients: true, edit_clients: false, delete_clients: false,
        view_requests: true, edit_requests: true, approve_requests: false,
        view_contracts: true, send_contracts: false,
        view_invoices: true, create_invoices: false,
        manage_staff: false, manage_permissions: false, view_audit: false, manage_settings: false
      }
    },
    {
      id: 'customer_service',
      name: 'خدمة عملاء ومتابعة',
      desc: 'استقبال استفسارات العملاء، والتحقق من صحة المستندات المرفقة والتنبيهات',
      userCount: 3,
      permissions: {
        view_clients: true, edit_clients: false, delete_clients: false,
        view_requests: true, edit_requests: false, approve_requests: false,
        view_contracts: false, send_contracts: false,
        view_invoices: false, create_invoices: false,
        manage_staff: false, manage_permissions: false, view_audit: false, manage_settings: false
      }
    }
  ]);
  const [selectedRoleId, setSelectedRoleId] = useState('super_admin');
  const [permissionSaved, setPermissionSaved] = useState(false);

  // Audit Logs state
  const [auditLogs] = useState([
    { id: 'LOG-8812', user: 'عبدالله السبيعي', role: 'مدير العمليات', action: 'تحديث حالة طلب', details: 'تغيير حالة طلب العميل محمد أحمد السالم إلى "تحت الإجراء"', timestamp: new Date(Date.now() - 1000 * 60 * 18).toISOString(), ip: '192.168.1.42', category: 'requests' },
    { id: 'LOG-8811', user: 'النظام الآلي', role: 'System', action: 'إصدار فاتورة إلكترونية', details: 'إصدار فاتورة أتعاب رقم INV-2024-049 بقيمة 3,500 ر.س', timestamp: new Date(Date.now() - 1000 * 60 * 45).toISOString(), ip: 'Internal', category: 'invoices' },
    { id: 'LOG-8810', user: 'سارة القحطاني', role: 'أخصائي معالجة', action: 'إرسال عقد إلكتروني', details: 'إرسال عقد تفويض ومتابعة جدولة للعميل خالد فهد العتيبي', timestamp: new Date(Date.now() - 1000 * 60 * 120).toISOString(), ip: '192.168.1.18', category: 'contracts' },
    { id: 'LOG-8809', user: 'عبدالله السبيعي', role: 'مدير العمليات', action: 'اعتماد مستند تمويلي', details: 'اعتماد مستند تقرير سمة والبيان البنكي للطلب #6034', timestamp: new Date(Date.now() - 1000 * 60 * 240).toISOString(), ip: '192.168.1.42', category: 'documents' },
    { id: 'LOG-8808', user: 'فيصل الشمري', role: 'أخصائي إعفاءات', action: 'تسجيل سداد دفعة', details: 'تأكيد استلام تحويل بنكي بقيمة 1,200 ر.س للدفعة الأولى', timestamp: new Date(Date.now() - 1000 * 60 * 360).toISOString(), ip: '192.168.1.25', category: 'payments' },
    { id: 'LOG-8807', user: 'مدير عام للنظام', role: 'Admin', action: 'تعديل إعدادات الرسوم', details: 'تحديث نسبة ضريبة القيمة المضافة 15% وحساب مصرف الراجحي', timestamp: new Date(Date.now() - 1000 * 60 * 720).toISOString(), ip: '192.168.1.1', category: 'settings' }
  ]);
  const [auditFilterCategory, setAuditFilterCategory] = useState('all');

  // System Settings state
  const [systemSettings, setSystemSettings] = useState({
    companyName: 'شركة ريفانس المالية للحلول والاستشارات',
    commercialRegistration: '7038821125',
    licenseNumber: '72/إ/202309',
    taxNumber: '310987654300003',
    vatRate: 15,
    vatEnabled: true,
    supportEmail: 'care@rifans.com.sa',
    supportPhone: '920033481',
    whatsappNumber: '0555021234',
    workingHours: 'من الأحد إلى الخميس: 9:00 ص - 6:00 م',
    bankName: 'مصرف الراجحي',
    ibanNumber: 'SA4480000492608010123456',
    autoContractReminders: true,
    requireOtpOnSign: true
  });
  const [settingsSavedToast, setSettingsSavedToast] = useState(false);

  // Fetch unread chat messages for admin
  useEffect(() => {
    if (!isSupabaseClientConfigured()) return;
    const fetchUnread = async () => {
      const { count } = await supabase.from('chat_messages').select('*', { count: 'exact', head: true })
        .eq('receiver_id', 'admin').eq('is_read', false);
      setUnreadChatCount(count || 0);
    };
    fetchUnread();
    const channelName = `unread-chat-admin-${Date.now()}`;
    const channel = supabase.channel(channelName)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'chat_messages' }, () => fetchUnread())
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);
  const handleDownloadPdf = useCallback(async () => {
    const el = contractContentRef.current;
    if (!el || !selectedContract) return;
    setIsDownloading(true);
    try {
      const sub = submissions.find(s => s.id === selectedContract.submission_id) || { data: {} };
      const products = Array.isArray(sub.data?.products)
        ? sub.data.products
        : (typeof sub.data?.products === 'string' ? safeParse(sub.data.products, []) : []);
      const totalDebt = products.reduce((acc: number, p: any) => acc + (Number(p.amount) || 0), 0) || 0;
      const isRescheduling = selectedContract.type === 'rescheduling_request' || sub.type === 'rescheduling_request';
      const isSeizedAmounts = selectedContract.type === 'seized_amounts_request' || sub.type === 'seized_amounts_request';

      (el as any).__contractData = {
        submissionId: selectedContract.file_number || selectedContract.id,
        submission: sub,
        selectedContract,
        isRescheduling,
        isSeizedAmounts,
        contractTitle: isRescheduling
          ? 'عقد تفويض ومتابعة طلب جدولة منتجات تمويلية'
          : (isSeizedAmounts ? 'عقد تفويض ومتابعة طلب إتاحة النسبة النظامية' : 'عقد تفويض ومتابعة طلب إعفاء تمويلي'),
        products,
        totalDebt,
        clientName: [sub.data?.firstName, sub.data?.middleName, sub.data?.lastName].filter(Boolean).join(' ') || 'العميل الكريم',
        nationalId: sub.data?.nationalId || sub.data?.userNationalId || '---',
        mobile: sub.data?.mobile || sub.data?.phone || '---',
        bank: sub.data?.bank || 'الجهة المالية',
        signatureData: selectedContract.signature_data || null,
        signedAt: selectedContract.signed_at || null,
        isAlreadySigned: !!selectedContract.signed_at,
        contractDate: new Date(selectedContract.created_at || Date.now()).toLocaleDateString('ar-SA'),
      };

      const { downloadContractPdf } = await import('../../lib/generateContractPdf');
      const fileId = selectedContract.file_number || selectedContract.id;
      await downloadContractPdf(el, `عقد ريفانس المالية - ${fileId}.pdf`);
    } catch (err) {
      console.error('Download failed:', err);
      alert('فشل تحميل العقد، يرجى المحاولة مرة أخرى');
    } finally {
      setIsDownloading(false);
    }
  }, [selectedContract, submissions]);

  useEffect(() => {
    fetchAllData();
  }, []);

  useEffect(() => {
    if (selectedContract && autoPrint) {
      const timer = setTimeout(() => {
        window.print();
        setAutoPrint(false);
      }, 500);
      return () => clearTimeout(timer);
    }
  }, [selectedContract, autoPrint]);

  const fetchAllData = async () => {
    setIsLoading(true);
    try {
      await Promise.all([
        fetchSubmissions(),
        fetchUsers(),
        fetchNotifications(),
        fetchContracts(),
        fetchInvoices(),
        getAdminPromissoryNotes().then(setPromissoryNotes).catch(console.error),
      ]);
    } catch (err) {
      console.error("Error fetching dashboard data:", err);
    } finally {
      setIsLoading(false);
    }
  };

  const fetchSubmissions = async () => {
    try {
      const data = await getAdminSubmissions();
      setSubmissions(data);
    } catch (err) {
      console.error(err);
    }
  };

  const fetchUsers = async () => {
    try {
      const data = await getAdminUsers();
      setUsers(data);
    } catch (err) {
      console.error(err);
    }
  };

  const fetchNotifications = async () => {
    try {
      const data = await getAdminNotifications();
      setNotifications(data);
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => subscribeAdminNotifications(() => { fetchNotifications(); }), []);

  const [notifSearch, setNotifSearch] = useState('');
  const adminUnread = notifications.filter(n => !n.is_read).length;

  const openAdminNotification = async (n: any) => {
    if (!n.is_read) {
      setNotifications(prev => prev.map(x => x.id === n.id ? { ...x, is_read: true } : x));
      try { await adminMarkRead(n.id); } catch (e) { console.error(e); }
    }
    const sub = n.submission_id ? submissions.find((x: any) => x.id === n.submission_id) : null;
    switch (n.target_type) {
      case 'customer':
        handleOpenUserProfile(n.customer_id || n.target_id);
        return;
      case 'promissory_note':
        if (n.target_id && n.target_id !== n.submission_id) { window.open(`#/promissory/${n.target_id}`, '_blank'); return; }
        break;
      case 'contract': {
        const c = contracts.find((x: any) => x.id === n.target_id || x.submission_id === n.submission_id);
        if (c) { setSelectedContract(c); return; }
        break;
      }
      case 'open_request':
        setActiveTab('open_request');
        return;
    }
    if (sub) { setSelectedSubmission(sub); fetchSubmissionHistory(sub.id); return; }
    if (n.customer_id) handleOpenUserProfile(n.customer_id);
  };

  const archiveAdminNotification = async (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    setNotifications(prev => prev.filter(x => x.id !== id));
    try { await adminArchive(id); } catch (err) { console.error(err); }
  };

  const markAllAdminRead = async () => {
    const ids = notifications.filter(n => !n.is_read).map(n => n.id);
    setNotifications(prev => prev.map(x => ({ ...x, is_read: true })));
    try { await adminMarkAllRead(ids); } catch (err) { console.error(err); }
  };

  const fetchContracts = async () => {
    try {
      const data = await getAdminContracts();
      setContracts(data);
    } catch (err) {
      console.error(err);
    }
  };

  const fetchInvoices = async () => {
    try {
      const data = await getAdminInvoices();
      setAdminInvoices(data);
    } catch (err) {
      console.error(err);
    }
  };

  const fetchSubmissionHistory = async (id: string) => {
    setIsHistoryLoading(true);
    try {
      const data = await apiGetSubmissionHistory(id);
      setSubmissionHistory(data);
    } catch (err) {
      console.error(err);
    } finally {
      setIsHistoryLoading(false);
    }
  };

  const updateStatus = async (id: string, status: string, comment?: string) => {
    try {
      await updateSubmissionStatus(id, status, comment);
      setSubmissions(submissions.map(s => s.id === id ? { ...s, status } : s));
      if (selectedSubmission?.id === id) {
        setSelectedSubmission({ ...selectedSubmission, status });
        fetchSubmissionHistory(id);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const sendContract = async (userId: string, submissionId: string) => {
    setPendingContractData({ userId, submissionId });
    setIsConfirmingSendContract(true);
  };

  /* تسجيل المبلغ الفعلي لنتيجة الطلب قبل إصدار الأتعاب (الفاتورة/السند) */
  const ensureRequestResult = async (submissionId: string): Promise<boolean> => {
    try {
      const { getRequestResult, recordRequestResult } = await import('../../lib/api');
      const res: any = await getRequestResult(submissionId);
      if (Number(res?.actual_amount) > 0) return true;

      const label =
        res?.type === 'rescheduling_request' || res?.type === 'scheduling_request'
          ? 'إجمالي مديونية المنتجات التي تمت إعادة جدولتها فعلياً'
          : res?.type === 'seized_amounts_request'
          ? 'المبلغ الذي تمت إتاحته أو استرداده فعلياً'
          : 'المبلغ المعفى فعلياً';

      const input = window.prompt(`أدخل ${label} (بالريال) وفقاً لمستند الجهة التمويلية:`);
      if (input === null) return false;
      const value = Number(String(input).replace(/[^\d.]/g, ''));
      if (!value || value <= 0) {
        alert('يرجى إدخال مبلغ صحيح أكبر من صفر.');
        return false;
      }
      await recordRequestResult(submissionId, value);
      fetchSubmissions();
      return true;
    } catch (err: any) {
      console.error(err);
      alert(err?.message || 'تعذر تسجيل المبلغ الفعلي لنتيجة الطلب.');
      return false;
    }
  };

  /* منع التكرار: إذا وُجد مستند نشط للطلب يُعرض الحالي، أو يُصدر بديل مع حفظ السابق وسبب الاستبدال */
  const [isIssuingDoc, setIsIssuingDoc] = useState(false);
  const handleExistingDoc = async (
    kind: 'invoice' | 'note',
    userId: string,
    submissionId: string,
  ): Promise<boolean> => {
    const api = await import('../../lib/api');
    const existing: any = kind === 'invoice'
      ? await api.getActiveInvoice(submissionId)
      : await api.getActivePromissoryNote(submissionId);
    if (!existing) return false;
    const label = kind === 'invoice' ? 'فاتورة' : 'سند لأمر';
    const wantsReplace = window.confirm(
      `يوجد ${label} نشط لهذا الطلب برقم ${existing.id}.\n\nاضغط «موافق» لإصدار ${label} بديل (يُحفظ السابق بحالة مستبدل)، أو «إلغاء» لعرض المستند الحالي.`,
    );
    if (!wantsReplace) {
      window.open(kind === 'invoice' ? `#/invoice/${submissionId}` : `#/promissory/${existing.id}`, '_blank');
      return true;
    }
    const reason = window.prompt(`اذكر سبب إصدار ${label} بديل:`);
    if (!reason || !reason.trim()) { alert('يجب ذكر سبب الاستبدال.'); return true; }
    if (!(await ensureRequestResult(submissionId))) return true;
    setIsIssuingDoc(true);
    try {
      if (kind === 'invoice') {
        await api.replaceInvoice(userId, submissionId, reason.trim());
        fetchSubmissions();
        window.open(`#/invoice/${submissionId}`, '_blank');
      } else {
        const res = await api.replacePromissoryNote(userId, submissionId, reason.trim());
        setPromissoryNotes(await getAdminPromissoryNotes());
        window.open(`#/promissory/${res.id}`, '_blank');
      }
    } catch (err) {
      alert((err as any)?.message || 'تعذر إصدار المستند البديل');
    } finally {
      setIsIssuingDoc(false);
    }
    return true;
  };

  const sendInvoice = async (userId: string, submissionId: string) => {
    if (isIssuingDoc) return;
    if (await handleExistingDoc('invoice', userId, submissionId)) return;
    if (!(await ensureRequestResult(submissionId))) return;
    setPendingInvoiceData({ userId, submissionId });
    setIsConfirmingSendInvoice(true);
  };

  const sendPromissory = async (userId: string, submissionId: string) => {
    if (isIssuingDoc) return;
    if (await handleExistingDoc('note', userId, submissionId)) return;
    if (!(await ensureRequestResult(submissionId))) return;
    setPendingPromissoryData({ userId, submissionId });
    setIsConfirmingSendPromissory(true);
  };

  const handleConfirmSendPromissory = async () => {
    if (!pendingPromissoryData || isIssuingDoc) return;
    const { userId, submissionId } = pendingPromissoryData;
    setIsIssuingDoc(true);
    try {
      const res = await apiSendPromissoryNote(userId, submissionId);
      setIsConfirmingSendPromissory(false);
      setPendingPromissoryData(null);
      setShowSuccessMessage(true);
      setTimeout(() => setShowSuccessMessage(false), 3000);
      const notes = await getAdminPromissoryNotes();
      setPromissoryNotes(notes);
      window.open(`#/promissory/${res.id}`, '_blank');
    } catch (err) {
      console.error(err);
      alert((err as any)?.message || 'حدث خطأ في إرسال سند الأمر');
    } finally {
      setIsIssuingDoc(false);
    }
  };

  const handleConfirmSendContract = async () => {
    if (!pendingContractData) return;
    const { userId, submissionId } = pendingContractData;
    
    try {
      await apiSendContract(userId, submissionId);
      setIsConfirmingSendContract(false);
      setPendingContractData(null);
      setShowSuccessMessage(true);
      setTimeout(() => setShowSuccessMessage(false), 3000);
      fetchContracts();
      fetchSubmissions();
    } catch (err) {
      console.error(err);
      alert('حدث خطأ');
    }
  };

  const handleConfirmSendInvoice = async () => {
    if (!pendingInvoiceData || isIssuingDoc) return;
    const { userId, submissionId } = pendingInvoiceData;
    setIsIssuingDoc(true);
    try {
      const res = await apiSendInvoice(userId, submissionId);
      setIsConfirmingSendInvoice(false);
      setPendingInvoiceData(null);
      if (res.existing) window.open(`#/invoice/${submissionId}`, '_blank');
      setShowSuccessMessage(true);
      setTimeout(() => setShowSuccessMessage(false), 3000);
      fetchSubmissions();
    } catch (err) {
      console.error(err);
      alert((err as any)?.message || 'حدث خطأ في إرسال الفاتورة');
    } finally {
      setIsIssuingDoc(false);
    }
  };


  // Stats calculation
  const stats = useMemo(() => {
    return {
      totalUsers: users.length,
      totalRequests: submissions.length,
      newRequests: submissions.filter(s => s.status === 'pending').length,
      processing: submissions.filter(s => s.status === 'processing').length,
      executing: submissions.filter(s => s.status === 'executing').length,
      completed: submissions.filter(s => s.status === 'completed').length,
      rejected: submissions.filter(s => s.status === 'rejected').length,
      contractsSent: contracts.length,
      pendingSignature: contracts.filter(c => !c.signed_at).length,
      signedContracts: contracts.filter(c => !!c.signed_at).length,
      totalRevenue: adminInvoices.filter(inv => inv.status === 'paid').reduce((sum, inv) => sum + Number(inv.amount || 0), 0),
    };
  }, [users, submissions, contracts, adminInvoices]);

  const getStatusLabel = (status: string) => {
    switch (status) {
      case 'pending': return 'جديد';
      case 'processing': return 'تحت الإجراء';
      case 'executing': return 'قيد التنفيذ';
      case 'contract_signature': return 'بانتظار التوقيع';
      case 'on_hold': return 'متوقف';
      case 'completed': return 'مكتمل';
      case 'rejected': return 'مرفوض';
      default: return status;
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'pending': return 'bg-blue-50 text-blue-600 border-blue-100';
      case 'processing': return 'bg-indigo-50 text-indigo-600 border-indigo-100';
      case 'executing': return 'bg-amber-50 text-amber-600 border-amber-100';
      case 'contract_signature': return 'bg-amber-50 text-amber-600 border-amber-100';
      case 'on_hold': return 'bg-gray-100 text-gray-700 border-gray-200';
      case 'completed': return 'bg-emerald-50 text-emerald-600 border-emerald-100';
      case 'rejected': return 'bg-rose-50 text-rose-600 border-rose-100';
      default: return 'bg-gray-50 text-gray-600 border-gray-100';
    }
  };

  const filteredSubmissions = useMemo(() => {
    return submissions.filter(s => {
      const search = searchTerm.toLowerCase();
      const userName = s.user_name || s.data?.firstName || '';
      const matchesSearch = 
        userName.toLowerCase().includes(search) || 
        (s.id || '').toLowerCase().includes(search) ||
        (s.data?.nationalId || s.data?.national_id || '').includes(search);
      
      const matchesStatus = statusFilter === 'all' || s.status === statusFilter;
      return matchesSearch && matchesStatus;
    });
  }, [submissions, searchTerm, statusFilter]);

  const filteredUsers = useMemo(() => {
    return users.filter(u => {
      const search = searchTerm.toLowerCase();
      return (u.name || '').toLowerCase().includes(search) || 
             (u.email || '').toLowerCase().includes(search) ||
             (u.national_id || u.nationalId || '').includes(search) ||
             (u.phone || u.mobile || '').includes(search);
    });
  }, [users, searchTerm]);

  const filteredContracts = useMemo(() => {
    return contracts.filter(c => {
      const search = searchTerm.toLowerCase();
      return (c.user_name || '').toLowerCase().includes(search) || 
             (c.file_number || '').toLowerCase().includes(search);
    });
  }, [contracts, searchTerm]);

  const getTabTitle = (tab: DashboardTab) => {
    switch (tab) {
      case 'home': return 'الرئيسية';
      case 'clients': return 'العملاء';
      case 'all_requests': return 'الطلبات';
      case 'service_requests': return 'طلبات الخدمات';
      case 'waive_requests': return 'طلبات الإعفاء';
      case 'rescheduling_requests': return 'طلبات الجدولة';
      case 'waive_rescheduling_management': return 'إدارة ومعالجة طلبات الإعفاء والجدولة';
      case 'contracts': return 'العقود';
      case 'invoices': return 'الفواتير';
      case 'reviews': return 'التقييمات';
      case 'employees': return 'الموظفون';
      case 'permissions': return 'الصلاحيات';
      case 'stats': return 'التقارير والإحصائيات';
      case 'notifications': return 'الإشعارات';
      case 'audit_log': return 'سجل العمليات';
      case 'settings': return 'الإعدادات';
      case 'promissory_notes': return 'سندات الأمر';
      case 'payments': return 'سداد المدفوعات';
      case 'document_request': return 'طلب مستند';
      case 'open_request': return 'طلب مفتوح';
      default: return '';
    }
  };

  const getTabIcon = (tab: DashboardTab) => {
    switch (tab) {
      case 'home': return <LayoutDashboard size={20} />;
      case 'clients': return <Users size={20} />;
      case 'all_requests': return <FolderOpen size={20} />;
      case 'service_requests': return <Briefcase size={20} />;
      case 'waive_requests': return <FileText size={20} />;
      case 'rescheduling_requests': return <RefreshCw size={20} />;
      case 'waive_rescheduling_management': return <FileSpreadsheet size={20} />;
      case 'contracts': return <PenTool size={20} />;
      case 'invoices': return <CreditCard size={20} />;
      case 'reviews': return <Star size={20} />;
      case 'employees': return <UserCheck size={20} />;
      case 'permissions': return <Lock size={20} />;
      case 'stats': return <TrendingUp size={20} />;
      case 'notifications': return <Bell size={20} />;
      case 'audit_log': return <History size={20} />;
      case 'settings': return <SlidersHorizontal size={20} />;
      case 'promissory_notes': return <ScrollText size={20} />;
      case 'payments': return <CreditCard size={20} />;
      case 'document_request': return <FileCheck size={20} />;
      case 'open_request': return <FileText size={20} />;
      default: return <LayoutDashboard size={20} />;
    }
  };

  const [statPopup, setStatPopup] = useState<{ label: string; items: any[] } | null>(null);

  const getStatItems = (type: string) => {
    switch (type) {
      case 'pending': return submissions.filter(s => s.status === 'pending').map(s => ({ name: s.user_name || 'عميل', id: s.id, date: s.created_at, type: s.type }));
      case 'processing': return submissions.filter(s => s.status === 'processing').map(s => ({ name: s.user_name || 'عميل', id: s.id, date: s.created_at, type: s.type }));
      case 'executing': return submissions.filter(s => s.status === 'executing').map(s => ({ name: s.user_name || 'عميل', id: s.id, date: s.created_at, type: s.type }));
      case 'completed': return submissions.filter(s => s.status === 'completed').map(s => ({ name: s.user_name || 'عميل', id: s.id, date: s.created_at, type: s.type }));
      case 'rejected': return submissions.filter(s => s.status === 'rejected').map(s => ({ name: s.user_name || 'عميل', id: s.id, date: s.created_at, type: s.type }));
      case 'pendingSignature': return contracts.filter(c => !c.signed_at).map(c => ({ name: c.user_name || 'عميل', id: c.id, date: c.created_at }));
      case 'signedContracts': return contracts.filter(c => !!c.signed_at).map(c => ({ name: c.user_name || 'عميل', id: c.id, date: c.signed_at }));
      case 'contractsSent': return contracts.map(c => ({ name: c.user_name || 'عميل', id: c.id, date: c.created_at }));
      case 'totalUsers': return users.map(u => ({ name: u.name || u.full_name || 'عميل', id: u.id, date: u.created_at }));
      case 'totalRequests': return submissions.map(s => ({ name: s.user_name || 'عميل', id: s.id, date: s.created_at, type: s.type }));
      default: return [];
    }
  };

  // Get clients who have submissions or used any service
  const clientsWithActivity = useMemo(() => {
    const userIds = new Set([
      ...submissions.map(s => s.userId || s.user_id),
      ...contracts.map(c => c.user_id),
      ...adminInvoices.map(inv => inv.user_id),
    ]);
    return users.filter(u => userIds.has(u.id));
  }, [users, submissions, contracts, adminInvoices]);

  const buildGeneratedDocument = useCallback((doc: AdminDocumentItem, selectedClient?: any | null): GeneratedDocumentPayload => {
    // Standalone general invoice: no submission required
    if (doc.type === 'general_invoice') {
      const client = selectedClient || users.find(u => u.id === doc.submissionId.replace('general-', '')) || null;
      const clientName = client?.name || client?.full_name || 'عميل';
      const clientNationalId = client?.national_id || client?.nationalId || '---';
      const clientPhone = client?.phone || client?.mobile || '---';
      const clientEmail = client?.email || '---';
      const issueDate = new Date(doc.date || Date.now()).toLocaleDateString('ar-SA');
      const amountNum = Number((doc as any).amount) || 0;
      const reason = (doc as any).reason || '---';
      const invoiceNumber = doc.id;
      const fileName = `فاتورة-عامة-${invoiceNumber}.pdf`;
      const documentTypeLabel = 'فاتورة عامة';

      const html = `
        <div dir="rtl" style="width:794px;min-height:1123px;background:#ffffff;padding:48px 44px;font-family:Tajawal,Arial,sans-serif;color:#22042C;box-sizing:border-box;">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:24px;border-bottom:4px solid #22042C;padding-bottom:18px;margin-bottom:24px;">
            <div style="flex:1;text-align:right;">
              <p style="margin:0 0 6px;font-size:15px;font-weight:700;color:#C5A059;">شركة ريفانس المالية</p>
              <h1 style="margin:0;font-size:30px;font-weight:900;line-height:1.35;">${escapeHtml(documentTypeLabel)}</h1>
              <p style="margin:8px 0 0;font-size:13px;line-height:1.9;color:#6b5b76;">فاتورة صادرة من إدارة ريفانس المالية للعميل المذكور أدناه.</p>
            </div>
            <img src="${rifansLogo}" alt="شعار ريفانس" style="width:180px;height:116px;object-fit:contain;" />
          </div>

          <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;background:#fcf8f0;border:1px solid #eadfc9;border-radius:18px;padding:16px 18px;margin-bottom:18px;">
            <div style="text-align:right;">
              <div style="font-size:18px;font-weight:900;">بيان الفاتورة</div>
              <div style="font-size:12px;color:#7a6a84;margin-top:4px;">رقم الفاتورة: ${escapeHtml(invoiceNumber)} • تاريخ الإصدار: ${escapeHtml(issueDate)}</div>
            </div>
            <div style="background:#22042C;color:#C5A059;border-radius:999px;padding:8px 16px;font-size:12px;font-weight:800;white-space:nowrap;">بانتظار السداد</div>
          </div>

          <table style="width:100%;border-collapse:collapse;margin-bottom:18px;font-size:13px;">
            <tbody>
              <tr>
                <td style="padding:10px 12px;border:1px solid #eadfc9;background:#fcf8f0;font-weight:700;">اسم العميل</td>
                <td style="padding:10px 12px;border:1px solid #eadfc9;">${escapeHtml(clientName)}</td>
                <td style="padding:10px 12px;border:1px solid #eadfc9;background:#fcf8f0;font-weight:700;">رقم الهوية</td>
                <td style="padding:10px 12px;border:1px solid #eadfc9;">${escapeHtml(clientNationalId)}</td>
              </tr>
              <tr>
                <td style="padding:10px 12px;border:1px solid #eadfc9;background:#fcf8f0;font-weight:700;">رقم الجوال</td>
                <td style="padding:10px 12px;border:1px solid #eadfc9;">${escapeHtml(clientPhone)}</td>
                <td style="padding:10px 12px;border:1px solid #eadfc9;background:#fcf8f0;font-weight:700;">البريد الإلكتروني</td>
                <td style="padding:10px 12px;border:1px solid #eadfc9;">${escapeHtml(clientEmail)}</td>
              </tr>
              <tr>
                <td style="padding:10px 12px;border:1px solid #eadfc9;background:#fcf8f0;font-weight:700;">المبلغ المستحق</td>
                <td style="padding:10px 12px;border:1px solid #eadfc9;font-weight:900;color:#22042C;">${escapeHtml(formatAmount(amountNum))} ر.س</td>
                <td style="padding:10px 12px;border:1px solid #eadfc9;background:#fcf8f0;font-weight:700;">العملة</td>
                <td style="padding:10px 12px;border:1px solid #eadfc9;">ريال سعودي</td>
              </tr>
            </tbody>
          </table>

          <div style="margin-bottom:18px;">
            <h2 style="margin:0 0 10px;font-size:16px;font-weight:900;color:#22042C;">وذلك مقابل</h2>
            <div style="padding:14px 16px;border:1px solid #eadfc9;border-radius:14px;background:#fffdf7;font-size:13px;line-height:2;color:#22042C;white-space:pre-wrap;">${escapeHtml(reason)}</div>
          </div>

          <div style="display:flex;justify-content:space-between;align-items:end;gap:20px;margin-top:28px;">
            <div style="font-size:12px;color:#7a6a84;line-height:1.9;">
              <div>تم إنشاء هذه الفاتورة من لوحة تحكم الإدارة.</div>
              <div>يرجى السداد عبر الوسائل المعتمدة.</div>
            </div>
            <img src="${rifansStampImg}" alt="ختم ريفانس" style="width:150px;height:150px;object-fit:contain;opacity:0.85;" />
          </div>
        </div>
      `;

      return {
        fileName,
        emailSubject: `${documentTypeLabel} - ${clientName}`,
        emailBody: `تم تجهيز ${documentTypeLabel} الخاصة بالعميل ${clientName} بمبلغ ${formatAmount(amountNum)} ر.س.`,
        html,
      };
    }

    const submission = submissions.find(s => s.id === doc.submissionId);
    if (!submission) {
      throw new Error('تعذر العثور على بيانات المستند');
    }

    const client = selectedClient || users.find(u => u.id === (submission.userId || submission.user_id)) || null;
    const contract = doc.type === 'contract'
      ? contracts.find(c => c.id === doc.id) || contracts.find(c => c.submission_id === doc.submissionId)
      : null;
    const invoice = doc.type === 'invoice'
      ? adminInvoices.find(inv => inv.id === doc.id) || adminInvoices.find(inv => inv.submission_id === doc.submissionId)
      : null;

    const products = getSubmissionProducts(submission);
    const totalDebt = products.reduce((acc: number, product: any) => acc + (Number(product.amount) || 0), 0);
    const clientName = client?.name
      || client?.full_name
      || submission.user_name
      || submission.data?.fullName
      || [submission.data?.firstName, submission.data?.middleName, submission.data?.lastName].filter(Boolean).join(' ')
      || 'عميل';
    const clientNationalId = client?.national_id || client?.nationalId || submission.data?.nationalId || submission.data?.national_id || '---';
    const clientPhone = client?.phone || client?.mobile || submission.data?.mobile || submission.data?.phone || '---';
    const clientEmail = client?.email || submission.user_email || '---';
    const issueDate = new Date(doc.date || submission.created_at || Date.now()).toLocaleDateString('ar-SA');
    const requestTypeLabel = getRequestTypeLabel(submission.type);
    const documentTypeLabel = getDocumentTypeLabel(doc.type);
    const fileName = `${documentTypeLabel}-${doc.submissionId}.pdf`;

    const productRows = products.length > 0
      ? products.map((product: any, index: number) => `
          <tr>
            <td style="padding:10px 12px;border:1px solid #eadfc9;">${index + 1}</td>
            <td style="padding:10px 12px;border:1px solid #eadfc9;">${escapeHtml(product.type || 'منتج تمويلي')}</td>
            <td style="padding:10px 12px;border:1px solid #eadfc9;">${escapeHtml(product.accountNumber || product.account_number || '---')}</td>
            <td style="padding:10px 12px;border:1px solid #eadfc9;">${escapeHtml(formatAmount(Number(product.amount) || 0))} ر.س</td>
          </tr>
        `).join('')
      : `
          <tr>
            <td colspan="4" style="padding:12px;border:1px solid #eadfc9;text-align:center;color:#7a6a84;">لا توجد منتجات مرفقة مع هذا الطلب</td>
          </tr>
        `;

    let summaryTitle = '';
    let summaryText = '';
    let statusBadge = '';
    let extraRows = '';
    let customBody = ''; // For receipt and authorization custom layouts

    switch (doc.type) {
      case 'contract':
        summaryTitle = 'بيان العقد';
        summaryText = 'هذه نسخة إدارية من عقد العميل الصادر ضمن الطلب ويمكن اعتمادها للطباعة أو المشاركة.';
        statusBadge = contract?.signed_at ? 'موقّع' : 'غير موقّع';
        extraRows = `
          <tr>
            <td style="padding:10px 12px;border:1px solid #eadfc9;background:#fcf8f0;font-weight:700;">رقم العقد</td>
            <td style="padding:10px 12px;border:1px solid #eadfc9;">${escapeHtml(contract?.id || doc.id)}</td>
            <td style="padding:10px 12px;border:1px solid #eadfc9;background:#fcf8f0;font-weight:700;">حالة التوقيع</td>
            <td style="padding:10px 12px;border:1px solid #eadfc9;">${escapeHtml(statusBadge)}</td>
          </tr>
          <tr>
            <td style="padding:10px 12px;border:1px solid #eadfc9;background:#fcf8f0;font-weight:700;">تاريخ التوقيع</td>
            <td style="padding:10px 12px;border:1px solid #eadfc9;">${escapeHtml(contract?.signed_at ? new Date(contract.signed_at).toLocaleDateString('ar-SA') : '---')}</td>
            <td style="padding:10px 12px;border:1px solid #eadfc9;background:#fcf8f0;font-weight:700;">الجهة التمويلية</td>
            <td style="padding:10px 12px;border:1px solid #eadfc9;">${escapeHtml(submission.data?.bank || '---')}</td>
          </tr>
        `;
        break;
      case 'invoice':
        summaryTitle = 'بيان الفاتورة';
        summaryText = 'هذه نسخة إدارية من الفاتورة الصادرة للعميل ويمكن استخدامها للطباعة أو الإرسال.';
        statusBadge = invoice?.status === 'paid' ? 'مسددة' : 'بانتظار السداد';
        extraRows = `
          <tr>
            <td style="padding:10px 12px;border:1px solid #eadfc9;background:#fcf8f0;font-weight:700;">رقم الفاتورة</td>
            <td style="padding:10px 12px;border:1px solid #eadfc9;">${escapeHtml(invoice?.id || doc.id)}</td>
            <td style="padding:10px 12px;border:1px solid #eadfc9;background:#fcf8f0;font-weight:700;">الحالة</td>
            <td style="padding:10px 12px;border:1px solid #eadfc9;">${escapeHtml(statusBadge)}</td>
          </tr>
          <tr>
            <td style="padding:10px 12px;border:1px solid #eadfc9;background:#fcf8f0;font-weight:700;">المبلغ المستحق</td>
            <td style="padding:10px 12px;border:1px solid #eadfc9;">${escapeHtml(formatAmount(Number(invoice?.amount) || 0))} ر.س</td>
            <td style="padding:10px 12px;border:1px solid #eadfc9;background:#fcf8f0;font-weight:700;">إجمالي المديونية</td>
            <td style="padding:10px 12px;border:1px solid #eadfc9;">${escapeHtml(formatAmount(Number(invoice?.total_debt) || totalDebt || 0))} ر.س</td>
          </tr>
        `;
        break;
      case 'authorization':
        summaryTitle = 'إقرار وتفويض';
        summaryText = '';
        statusBadge = 'ساري';
        extraRows = `
          <tr>
            <td style="padding:10px 12px;border:1px solid #eadfc9;background:#fcf8f0;font-weight:700;">رقم الطلب</td>
            <td style="padding:10px 12px;border:1px solid #eadfc9;">${escapeHtml(submission.id)}</td>
            <td style="padding:10px 12px;border:1px solid #eadfc9;background:#fcf8f0;font-weight:700;">نوع الطلب</td>
            <td style="padding:10px 12px;border:1px solid #eadfc9;">${escapeHtml(requestTypeLabel)}</td>
          </tr>
          <tr>
            <td style="padding:10px 12px;border:1px solid #eadfc9;background:#fcf8f0;font-weight:700;">الجهة التمويلية</td>
            <td style="padding:10px 12px;border:1px solid #eadfc9;">${escapeHtml(submission.data?.bank || '---')}</td>
            <td style="padding:10px 12px;border:1px solid #eadfc9;background:#fcf8f0;font-weight:700;">الحالة الحالية</td>
            <td style="padding:10px 12px;border:1px solid #eadfc9;">${escapeHtml(getStatusLabel(submission.status))}</td>
          </tr>
        `;
        // Full authorization legal text
        customBody = `
          <div style="margin-top:20px;font-size:13px;line-height:2.1;color:#22042C;">
            <h1 style="text-align:center;font-size:24px;font-weight:900;margin:0 0 16px;">إقرار وتفويض</h1>
            <p style="margin:0 0 14px;">أنا الموقع أدناه، أقرّ وأفوض بمحض إرادتي الكاملة، وبكامل أهليتي المعتبرة شرعًا ونظامًا، لشركة ريفانس المالية، للقيام بكافة الإجراءات اللازمة لدراسة ومعالجة حالتي الائتمانية والمالية، وذلك لغرض تقديم ومتابعة الطلب المقدم مني والمتعلق بخدمات (الإعفاء / تسوية المديونيات / إعادة الجدولة / أي خدمات مالية ذات صلة).</p>
            <hr style="border:none;border-top:1px solid #eadfc9;margin:14px 0;">

            <h3 style="font-size:15px;font-weight:900;margin:14px 0 8px;">أولًا: الإقرارات</h3>
            <p style="margin:0 0 6px;">أقرّ وأتعهد بما يلي:</p>
            <ol style="margin:0 0 14px;padding-right:20px;">
              <li style="margin-bottom:4px;">أن جميع البيانات والمعلومات والمستندات التي قمت بتقديمها صحيحة ودقيقة ومحدثة، وأتحمل كامل المسؤولية القانونية والنظامية في حال ثبوت خلاف ذلك.</li>
              <li style="margin-bottom:4px;">أنني قمت بتقديم الطلب برغبتي الحرة دون أي ضغط أو إكراه، وعلى علم تام بكافة تبعاته.</li>
              <li style="margin-bottom:4px;">أن تقديم الطلب لا يُعد ضمانًا للموافقة عليه، وأن القرار النهائي يخضع لسياسات وإجراءات الجهات التمويلية أو المختصة.</li>
              <li style="margin-bottom:4px;">التزامي بتزويد الشركة بأي معلومات أو مستندات إضافية تُطلب مني خلال فترة دراسة الطلب.</li>
              <li style="margin-bottom:4px;">موافقتي على استخدام بياناتي لأغراض تحليل ودراسة الحالة المالية والائتمانية واتخاذ القرار المناسب.</li>
              <li style="margin-bottom:4px;">علمي بأن أي تأخير في تزويد المعلومات قد يؤثر على مدة معالجة الطلب.</li>
              <li style="margin-bottom:4px;">إقراري بعدم تقديم معلومات مضللة أو إخفاء أي بيانات جوهرية قد تؤثر على نتيجة الطلب.</li>
            </ol>
            <hr style="border:none;border-top:1px solid #eadfc9;margin:14px 0;">

            <h3 style="font-size:15px;font-weight:900;margin:14px 0 8px;">ثانيًا: نطاق التفويض</h3>
            <p style="margin:0 0 6px;">أفوض شركة ريفانس المالية تفويضًا صريحًا وواضحًا بما يلي:</p>
            <ol style="margin:0 0 14px;padding-right:20px;">
              <li style="margin-bottom:4px;">الاطلاع على سجلاتي الائتمانية لدى الجهات المرخصة (مثل سمة أو أي جهات ذات علاقة).</li>
              <li style="margin-bottom:4px;">الاستعلام عن بياناتي لدى الجهات الحكومية والخاصة، بما في ذلك الجهات ذات العلاقة بالخدمات المالية.</li>
              <li style="margin-bottom:4px;">التواصل نيابةً مع البنوك، شركات التمويل، الجهات الدائنة، وشركات التحصيل.</li>
              <li style="margin-bottom:4px;">التفاوض نيابةً عني بشأن تسوية المديونيات أو إعادة جدولة الالتزامات المالية.</li>
              <li style="margin-bottom:4px;">تقديم ومتابعة طلبات الإعفاء أو التسوية أو أي خدمات مرتبطة بحالتي المالية.</li>
              <li style="margin-bottom:4px;">استلام وإرسال المراسلات المتعلقة بالطلب عبر الوسائل الرسمية (رسائل نصية، بريد إلكتروني، اتصال هاتفي).</li>
              <li style="margin-bottom:4px;">تمثيلي أمام الجهات ذات العلاقة في حدود ما يخدم معالجة الطلب دون الإخلال بالأنظمة.</li>
            </ol>
            <hr style="border:none;border-top:1px solid #eadfc9;margin:14px 0;">

            <h3 style="font-size:15px;font-weight:900;margin:14px 0 8px;">ثالثًا: مدة التفويض وسريانه</h3>
            <ul style="margin:0 0 14px;padding-right:20px;list-style:disc;">
              <li style="margin-bottom:4px;">يبدأ سريان هذا التفويض من تاريخ الموافقة عليه، ويستمر حتى الانتهاء من معالجة الطلب أو إلغائه بناءً على طلب خطي مني.</li>
              <li style="margin-bottom:4px;">يحق للشركة تعليق أو إنهاء الإجراءات في حال عدم التزامي بتزويد المعلومات أو مخالفة الشروط.</li>
              <li style="margin-bottom:4px;">يظل التفويض ساريًا خلال فترة متابعة الطلب وحتى إغلاقه رسميًا.</li>
            </ul>
            <hr style="border:none;border-top:1px solid #eadfc9;margin:14px 0;">

            <h3 style="font-size:15px;font-weight:900;margin:14px 0 8px;">رابعًا: حماية البيانات والخصوصية</h3>
            <ol style="margin:0 0 14px;padding-right:20px;">
              <li style="margin-bottom:4px;">أوافق على جمع ومعالجة واستخدام بياناتي الشخصية والمالية لأغراض دراسة الطلب وتنفيذه.</li>
              <li style="margin-bottom:4px;">تلتزم شركة ريفانس المالية بالحفاظ على سرية البيانات وعدم الإفصاح عنها إلا للجهات ذات العلاقة وبما يخدم الطلب.</li>
              <li style="margin-bottom:4px;">يتم التعامل مع البيانات وفق الأنظمة واللوائح المعمول بها في المملكة العربية السعودية.</li>
              <li style="margin-bottom:4px;">أوافق على أرشفة البيانات واستخدامها لأغراض تحسين الخدمة والتحليل الداخلي.</li>
            </ol>
            <hr style="border:none;border-top:1px solid #eadfc9;margin:14px 0;">

            <h3 style="font-size:15px;font-weight:900;margin:14px 0 8px;">خامسًا: المسؤولية القانونية</h3>
            <ol style="margin:0 0 14px;padding-right:20px;">
              <li style="margin-bottom:4px;">يقر المفوِّض بأنه اطلع على كامل شروط وأحكام هذا التفويض وفهمها.</li>
              <li style="margin-bottom:4px;">يتحمل المفوِّض كامل المسؤولية عن صحة المعلومات المقدمة.</li>
              <li style="margin-bottom:4px;">لا تتحمل شركة ريفانس المالية أي مسؤولية عن أي قرارات تتخذها الجهات التمويلية أو المختصة بشأن الطلب.</li>
              <li style="margin-bottom:4px;">يخضع هذا الإقرار والتفويض للأنظمة واللوائح المعمول بها في المملكة العربية السعودية.</li>
            </ol>
            <hr style="border:none;border-top:1px solid #eadfc9;margin:14px 0;">

            <h3 style="font-size:15px;font-weight:900;margin:14px 0 8px;">سادسًا: بيانات المفوِّض</h3>
          </div>
        `;
        break;
      case 'receipt':
      default:
        summaryTitle = 'إفادة استلام الطلب';
        summaryText = '';
        statusBadge = getStatusLabel(submission.status);
        extraRows = `
          <tr>
            <td style="padding:10px 12px;border:1px solid #eadfc9;background:#fcf8f0;font-weight:700;">رقم الطلب</td>
            <td style="padding:10px 12px;border:1px solid #eadfc9;">${escapeHtml(submission.id)}</td>
            <td style="padding:10px 12px;border:1px solid #eadfc9;background:#fcf8f0;font-weight:700;">نوع الطلب</td>
            <td style="padding:10px 12px;border:1px solid #eadfc9;">${escapeHtml(requestTypeLabel)}</td>
          </tr>
          <tr>
            <td style="padding:10px 12px;border:1px solid #eadfc9;background:#fcf8f0;font-weight:700;">تاريخ الاستلام</td>
            <td style="padding:10px 12px;border:1px solid #eadfc9;">${escapeHtml(new Date(submission.created_at).toLocaleDateString('ar-SA'))}</td>
            <td style="padding:10px 12px;border:1px solid #eadfc9;background:#fcf8f0;font-weight:700;">الحالة الحالية</td>
            <td style="padding:10px 12px;border:1px solid #eadfc9;">${escapeHtml(statusBadge)}</td>
          </tr>
        `;
        // Custom receipt body with formal letter
        customBody = `
          <div style="margin-top:16px;font-size:13px;line-height:2.1;color:#22042C;">
            <p style="margin:0 0 12px;">جاري العمل على مراجعة الطلب من قبل الفريق المختص وفق الإجراءات المعتمدة.</p>
            <p style="margin:0 0 12px;">سيتم دراسة الطلب والتأكد من اكتمال البيانات والمرفقات، وفي حال الحاجة إلى أي معلومات إضافية سيتم التواصل معكم مباشرة.</p>
            <p style="margin:0 0 12px;">نأمل التكرم بالانتظار لحين الانتهاء من إجراءات المراجعة، وسيتم إشعاركم بحالة الطلب فور التحديث.</p>
            <p style="margin:0 0 4px;">شاكرين ثقتكم بنا،</p>
            <p style="margin:0 0 20px;font-weight:700;">وتفضلوا بقبول فائق الاحترام والتقدير</p>
          </div>
        `;
        break;
    }

    // Build the HTML - receipt and authorization use customBody for different layout
    const isReceipt = doc.type === 'receipt' || (!['contract','invoice','authorization'].includes(doc.type));
    const isAuthorization = doc.type === 'authorization';

    const html = `
      <div dir="rtl" style="width:794px;min-height:1123px;background:#ffffff;padding:30px 44px 44px;font-family:Tajawal,Arial,sans-serif;color:#22042C;box-sizing:border-box;position:relative;">
        <!-- Official Letterhead -->
        <div style="border-bottom:3px solid #22042C;padding-bottom:14px;margin-bottom:18px;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:20px;">
            <div style="flex:1;text-align:right;">
              <h1 style="margin:0;font-size:22px;font-weight:900;color:#22042C;line-height:1.3;">شركة ريفانس المالية</h1>
              <p style="margin:4px 0 0;font-size:11px;color:#6b5b76;font-weight:600;letter-spacing:0.3px;">RIFANS FINANCIAL COMPANY</p>
              <p style="margin:6px 0 0;font-size:10.5px;color:#7a6a84;line-height:1.6;">شركة ذات مسؤولية محدودة • السجل التجاري: 7038821125</p>
            </div>
            <img src="${rifansLogo}" alt="شعار ريفانس" style="width:120px;height:78px;object-fit:contain;" />
            <div style="flex:1;text-align:left;direction:ltr;font-size:10.5px;color:#7a6a84;line-height:1.7;">
              <div>📞 +966 56 200 0000</div>
              <div>✉ info@rifans.net</div>
              <div>🌐 rifanss.com</div>
              <div>📍 المملكة العربية السعودية</div>
            </div>
          </div>
        </div>

        <!-- Document Title Bar -->
        <div style="background:linear-gradient(135deg,#22042C 0%,#3a0a4a 100%);color:#ffffff;border-radius:12px;padding:14px 20px;margin-bottom:20px;display:flex;justify-content:space-between;align-items:center;">
          <div>
            <h2 style="margin:0;font-size:20px;font-weight:900;color:#C5A059;">${escapeHtml(documentTypeLabel)}</h2>
            ${(!isReceipt && !isAuthorization) ? `<p style="margin:4px 0 0;font-size:11px;color:#e6dfee;line-height:1.6;">${escapeHtml(summaryText)}</p>` : ''}
          </div>
          <div style="text-align:left;font-size:10.5px;color:#e6dfee;line-height:1.7;direction:ltr;">
            <div>Ref: ${escapeHtml(doc.submissionId)}</div>
            <div>Date: ${escapeHtml(issueDate)}</div>
          </div>
        </div>

        ${isReceipt ? `
          <!-- Receipt greeting -->
          <p style="font-size:14px;margin:0 0 8px;line-height:1.8;">عزيزي العميل / <strong>${escapeHtml(clientName)}</strong></p>
          <p style="font-size:13px;margin:0 0 16px;line-height:1.8;">نود إشعاركم بأنه تم استلام طلبكم بنجاح،</p>
        ` : ''}

        <!-- Status badge inline -->
        <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:14px;">
          <div style="font-size:15px;font-weight:800;color:#22042C;">${escapeHtml(summaryTitle)}</div>
          <div style="background:#22042C;color:#C5A059;border-radius:999px;padding:6px 14px;font-size:11px;font-weight:800;white-space:nowrap;">${escapeHtml(statusBadge)}</div>
        </div>

        <!-- Client data table -->
        <table style="width:100%;border-collapse:collapse;margin-bottom:18px;font-size:13px;">
          <tbody>
            <tr>
              <td style="padding:10px 12px;border:1px solid #eadfc9;background:#fcf8f0;font-weight:700;">اسم العميل</td>
              <td style="padding:10px 12px;border:1px solid #eadfc9;">${escapeHtml(clientName)}</td>
              <td style="padding:10px 12px;border:1px solid #eadfc9;background:#fcf8f0;font-weight:700;">رقم الهوية</td>
              <td style="padding:10px 12px;border:1px solid #eadfc9;">${escapeHtml(clientNationalId)}</td>
            </tr>
            <tr>
              <td style="padding:10px 12px;border:1px solid #eadfc9;background:#fcf8f0;font-weight:700;">رقم الجوال</td>
              <td style="padding:10px 12px;border:1px solid #eadfc9;">${escapeHtml(clientPhone)}</td>
              <td style="padding:10px 12px;border:1px solid #eadfc9;background:#fcf8f0;font-weight:700;">البريد الإلكتروني</td>
              <td style="padding:10px 12px;border:1px solid #eadfc9;">${escapeHtml(clientEmail)}</td>
            </tr>
            ${extraRows}
          </tbody>
        </table>

        <!-- Products table -->
        <div style="margin-bottom:18px;">
          <h2 style="margin:0 0 10px;font-size:16px;font-weight:900;color:#22042C;">بيانات المنتجات التمويلية</h2>
          <table style="width:100%;border-collapse:collapse;font-size:12px;">
            <thead>
              <tr style="background:#22042C;color:#ffffff;">
                <th style="padding:10px 12px;border:1px solid #22042C;">#</th>
                <th style="padding:10px 12px;border:1px solid #22042C;">المنتج</th>
                <th style="padding:10px 12px;border:1px solid #22042C;">رقم الحساب</th>
                <th style="padding:10px 12px;border:1px solid #22042C;">المبلغ</th>
              </tr>
            </thead>
            <tbody>
              ${productRows}
            </tbody>
          </table>
        </div>

        ${customBody}

        ${isAuthorization ? `
          <!-- Authorization client data at bottom -->
          <table style="width:100%;border-collapse:collapse;margin-bottom:18px;font-size:13px;">
            <tbody>
              <tr>
                <td style="padding:10px 12px;border:1px solid #eadfc9;background:#fcf8f0;font-weight:700;">الاسم الكامل</td>
                <td style="padding:10px 12px;border:1px solid #eadfc9;">${escapeHtml(clientName)}</td>
              </tr>
              <tr>
                <td style="padding:10px 12px;border:1px solid #eadfc9;background:#fcf8f0;font-weight:700;">رقم الهوية</td>
                <td style="padding:10px 12px;border:1px solid #eadfc9;">${escapeHtml(clientNationalId)}</td>
              </tr>
              <tr>
                <td style="padding:10px 12px;border:1px solid #eadfc9;background:#fcf8f0;font-weight:700;">رقم الجوال</td>
                <td style="padding:10px 12px;border:1px solid #eadfc9;">${escapeHtml(clientPhone)}</td>
              </tr>
              <tr>
                <td style="padding:10px 12px;border:1px solid #eadfc9;background:#fcf8f0;font-weight:700;">تاريخ الإقرار</td>
                <td style="padding:10px 12px;border:1px solid #eadfc9;">${escapeHtml(issueDate)}</td>
              </tr>
              <tr>
                <td style="padding:10px 12px;border:1px solid #eadfc9;background:#fcf8f0;font-weight:700;">التوقيع</td>
                <td style="padding:10px 12px;border:1px solid #eadfc9;">${contract?.signature_data ? `<img src="${contract.signature_data}" style="height:50px;" />` : '___________________'}</td>
              </tr>
            </tbody>
          </table>
        ` : ''}

        <!-- Stamp & Signature Block -->
        <div style="display:flex;justify-content:space-between;align-items:flex-end;gap:20px;margin-top:24px;padding:16px 0;border-top:1px dashed #d4c4b0;">
          <div style="font-size:11px;color:#7a6a84;line-height:1.8;">
            <div><strong style="color:#22042C;">نوع الخدمة:</strong> ${escapeHtml(requestTypeLabel)}</div>
            <div><strong style="color:#22042C;">الجهة التمويلية:</strong> ${escapeHtml(submission.data?.bank || '---')}</div>
            <div style="margin-top:6px;font-size:10px;font-style:italic;">صادرة عن إدارة شركة ريفانس المالية</div>
          </div>
          <img src="${rifansStampImg}" alt="ختم ريفانس المالية" style="width:130px;height:130px;object-fit:contain;opacity:0.92;" />
        </div>

        <!-- Official Footer -->
        <div style="margin-top:auto;padding-top:18px;">
          <div style="border-top:3px solid #C5A059;padding-top:10px;">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:16px;font-size:10px;color:#6b5b76;">
              <div style="text-align:right;line-height:1.6;">
                <div style="font-weight:800;color:#22042C;font-size:11px;">شركة ريفانس المالية</div>
                <div>السجل التجاري: 7038821125</div>
              </div>
              <div style="text-align:center;line-height:1.6;direction:ltr;">
                <div>📞 +966 56 200 0000 • ✉ info@rifans.net</div>
                <div>🌐 www.rifanss.com</div>
              </div>
              <div style="text-align:left;line-height:1.6;">
                <div>المملكة العربية السعودية</div>
                <div style="color:#9a8aa4;font-size:9px;">© ${new Date().getFullYear()} جميع الحقوق محفوظة</div>
              </div>
            </div>
            <div style="text-align:center;margin-top:8px;font-size:9px;color:#9a8aa4;font-style:italic;">
              هذه وثيقة رسمية صادرة إلكترونياً من شركة ريفانس المالية ولا تتطلب توقيعاً يدوياً.
            </div>
          </div>
        </div>
      </div>
    `;

    return {
      fileName,
      emailSubject: `${documentTypeLabel} - ${clientName}`,
      emailBody: `تم تجهيز ${documentTypeLabel} الخاص بالعميل ${clientName} ورابط المستند مرفق أدناه.`,
      html,
    };
  }, [adminInvoices, contracts, submissions, users, getStatusLabel]);

  const withTemporaryDocumentElement = useCallback(async (
    doc: AdminDocumentItem,
    selectedClient: any | null,
    callback: (element: HTMLElement, payload: GeneratedDocumentPayload) => Promise<void>
  ) => {
    const payload = buildGeneratedDocument(doc, selectedClient);
    const mount = document.createElement('div');
    mount.style.position = 'fixed';
    mount.style.left = '-10000px';
    mount.style.top = '0';
    mount.style.opacity = '0';
    mount.style.pointerEvents = 'none';
    mount.innerHTML = payload.html;
    document.body.appendChild(mount);

    const element = mount.firstElementChild as HTMLElement | null;
    if (!element) {
      document.body.removeChild(mount);
      throw new Error('تعذر تجهيز المستند');
    }

    try {
      await callback(element, payload);
    } finally {
      document.body.removeChild(mount);
    }
  }, [buildGeneratedDocument]);

  const handleDocumentAction = useCallback(async (
    doc: AdminDocumentItem,
    action: 'download' | 'print' | 'send',
    selectedClient: any | null
  ) => {
    if (action === 'send' && !docEmailAddress.trim()) {
      alert('يرجى إدخال عنوان البريد الإلكتروني');
      return;
    }

    const actionKey = `${action}-${doc.id}`;
    setActiveDocAction(actionKey);

    try {
      // For contract type, use the actual contract view from "عقودي" section
      if (doc.type === 'contract') {
        const contractObj = contracts.find(c => c.id === doc.id) || contracts.find(c => c.submission_id === doc.submissionId);
        if (!contractObj) {
          alert('لم يتم العثور على العقد');
          return;
        }

        // Set the selected contract to render it
        setSelectedContract(contractObj);

        // Wait for the contract to render in the DOM
        await new Promise<void>(resolve => {
          const checkRef = () => {
            if (contractContentRef.current) {
              resolve();
            } else {
              requestAnimationFrame(checkRef);
            }
          };
          requestAnimationFrame(checkRef);
        });
        // Extra delay for images/fonts to load
        await new Promise(r => setTimeout(r, 500));

        const el = contractContentRef.current;
        if (!el) {
          alert('تعذر تجهيز العقد');
          return;
        }

        const fileName = `عقد-${contractObj.file_number || contractObj.id}.pdf`;

        if (action === 'download') {
          const { downloadContractPdf } = await import('../../lib/generateContractPdf');
          await downloadContractPdf(el, fileName);
        } else if (action === 'print') {
          const { printContractPdf } = await import('../../lib/generateContractPdf');
          await printContractPdf(el);
        } else {
          const { generateContractPdf } = await import('../../lib/generateContractPdf');
          const { blob } = await generateContractPdf(el, fileName);
          const file = new File([blob], fileName, { type: 'application/pdf' });
          const uploaded = await uploadDocument(file);
          const clientName = selectedClient?.name || selectedClient?.full_name || 'العميل';
          const emailSubject = `عقد العميل - ${clientName}`;
          const emailBody = `مرفق لكم عقد العميل ${clientName}`;
          const mailtoUrl = `mailto:${docEmailAddress.trim()}?subject=${encodeURIComponent(emailSubject)}&body=${encodeURIComponent(`${emailBody}\n\nرابط المستند:\n${uploaded.filePath}`)}`;
          try { await navigator.clipboard.writeText(uploaded.filePath); } catch {}
          const opened = window.open(mailtoUrl, '_blank');
          if (!opened) { window.location.href = mailtoUrl; }
          alert(`تم تجهيز المستند بنجاح ✅\nتم نسخ الرابط إلى الحافظة.\n\nالرابط:\n${uploaded.filePath}`);
          setDocEmailDocId(null);
          setDocEmailTarget('');
          setDocEmailAddress('');
        }

        // Keep the contract view open so user can see it
        return;
      }

      // For non-contract types, use the generated document template
      await withTemporaryDocumentElement(doc, selectedClient, async (element, payload) => {
        if (action === 'download') {
          const { downloadContractPdf } = await import('../../lib/generateContractPdf');
          await downloadContractPdf(element, payload.fileName);
          return;
        }

        if (action === 'print') {
          const { printContractPdf } = await import('../../lib/generateContractPdf');
          await printContractPdf(element);
          return;
        }

        const { generateContractPdf } = await import('../../lib/generateContractPdf');
        const { blob } = await generateContractPdf(element, payload.fileName);
        const file = new File([blob], payload.fileName, { type: 'application/pdf' });
        const uploaded = await uploadDocument(file);

        const mailtoUrl = `mailto:${docEmailAddress.trim()}?subject=${encodeURIComponent(payload.emailSubject)}&body=${encodeURIComponent(`${payload.emailBody}\n\nرابط المستند:\n${uploaded.filePath}`)}`;
        try { await navigator.clipboard.writeText(uploaded.filePath); } catch {}
        const opened = window.open(mailtoUrl, '_blank');
        if (!opened) { window.location.href = mailtoUrl; }
        alert(`تم تجهيز المستند بنجاح ✅\nتم نسخ الرابط إلى الحافظة.\n\nالرابط:\n${uploaded.filePath}`);
      });

      if (action === 'send') {
        setDocEmailDocId(null);
        setDocEmailTarget('');
        setDocEmailAddress('');
      }
    } catch (err) {
      console.error('Document action failed:', err);
      alert(
        action === 'send'
          ? 'تعذر تجهيز المستند للإرسال، حاول مرة أخرى'
          : action === 'print'
            ? 'تعذر تجهيز المستند للطباعة، حاول مرة أخرى'
            : 'تعذر تحميل المستند، حاول مرة أخرى'
      );
    } finally {
      setActiveDocAction(null);
    }
  }, [docEmailAddress, withTemporaryDocumentElement, contracts, submissions]);

  const renderDocumentRequest = () => {
    const selectedClient = clientsWithActivity.find(c => c.id === docSelectedClient);
    
    // Find documents for selected client
    const clientContracts = contracts.filter(c => c.user_id === docSelectedClient);
    const clientInvoices = adminInvoices.filter(inv => inv.user_id === docSelectedClient);
    const clientSubmissions = submissions.filter(s => (s.userId || s.user_id) === docSelectedClient);

    const getDocuments = (): AdminDocumentItem[] => {
      switch (docType) {
        case 'contract':
          return clientContracts.map(c => ({
            id: c.id,
            submissionId: c.submission_id,
            label: `عقد - ${c.signed_at ? 'موقّع' : 'غير موقّع'}`,
            date: c.created_at,
            signed: !!c.signed_at,
            type: 'contract' as const,
          }));
        case 'invoice':
          return clientInvoices.map(inv => ({
            id: inv.id,
            submissionId: inv.submission_id,
            label: `فاتورة - ${inv.status === 'paid' ? 'مدفوعة' : 'معلقة'}`,
            date: inv.created_at,
            signed: false,
            type: 'invoice' as const,
          }));
        case 'receipt':
          return clientSubmissions.map(s => ({
            id: `receipt-${s.id}`,
            submissionId: s.id,
            label: `إفادة استلام - ${s.type === 'waive_request' ? 'إعفاء' : s.type === 'rescheduling_request' ? 'جدولة' : 'خدمة'}`,
            date: s.created_at,
            signed: false,
            type: 'receipt' as const,
          }));
        case 'authorization':
          return clientSubmissions.map(s => ({
            id: `authorization-${s.id}`,
            submissionId: s.id,
            label: `إقرار وتفويض - ${s.type === 'waive_request' ? 'إعفاء' : s.type === 'rescheduling_request' ? 'جدولة' : 'خدمة'}`,
            date: s.created_at,
            signed: false,
            type: 'authorization' as const,
          }));
        case 'general_invoice': {
          const amt = Number(generalInvAmount) || 0;
          if (amt <= 0 || !generalInvReason.trim()) return [];
          const invId = `GINV-${Date.now()}`;
          return [{
            id: invId,
            submissionId: `general-${docSelectedClient}`,
            label: `فاتورة عامة - ${formatAmount(amt)} ر.س`,
            date: new Date().toISOString(),
            signed: false,
            type: 'general_invoice' as const,
            amount: amt,
            reason: generalInvReason.trim(),
          }];
        }
        default: return [];
      }
    };

    const docs = docType ? getDocuments() : [];

    const handleDownloadDoc = (doc: AdminDocumentItem) => {
      handleDocumentAction(doc, 'download', selectedClient);
    };

    const handlePrintDoc = (doc: AdminDocumentItem) => {
      handleDocumentAction(doc, 'print', selectedClient);
    };

    const handleSendEmail = async (doc: AdminDocumentItem) => {
      await handleDocumentAction(doc, 'send', selectedClient);
    };

    return (
      <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
        <Card className="p-3 sm:p-4 md:p-6">
          <h3 className="text-sm font-bold text-brand dark:text-gold mb-6 flex items-center gap-2">
            <FileCheck size={18} className="text-purple-600" />
            طلب مستند
          </h3>

          {/* Step 1: Select Client */}
          <div className="mb-5">
            <label className="block text-[12px] font-bold text-brand dark:text-white mb-2">الرجاء اختيار العميل</label>
            <select
              value={docSelectedClient}
              onChange={(e) => {
                setDocSelectedClient(e.target.value);
                setDocType('');
                setDocEmailDocId(null);
                setDocEmailTarget('');
                setDocEmailAddress('');
              }}
              className="w-full p-2.5 rounded-[12px] border border-gold/30 text-[13px] focus:border-gold focus:ring-1 focus:ring-gold/30 outline-none bg-white dark:bg-[#06010a] dark:text-white"
            >
              <option value="">-- اختر العميل --</option>
              {clientsWithActivity.map(c => (
                <option key={c.id} value={c.id}>{c.name || c.full_name || 'عميل'} - {c.national_id || c.phone || ''}</option>
              ))}
            </select>
          </div>

          {/* Step 2: Select Document Type */}
          {docSelectedClient && (
            <div className="mb-5 animate-in fade-in duration-300">
              <label className="block text-[12px] font-bold text-brand dark:text-white mb-2">نوع المستند</label>
              <select
                value={docType}
                onChange={(e) => {
                  setDocType(e.target.value as AdminDocumentKind | '');
                  setDocEmailDocId(null);
                  setDocEmailTarget('');
                  setDocEmailAddress('');
                  setGeneralInvAmount('');
                  setGeneralInvReason('');
                }}
                className="w-full p-2.5 rounded-[12px] border border-gold/30 text-[13px] focus:border-gold focus:ring-1 focus:ring-gold/30 outline-none bg-white dark:bg-[#06010a] dark:text-white"
              >
                <option value="">-- اختر نوع المستند --</option>
                <option value="receipt">إفادة باستلام الطلب</option>
                <option value="contract">عقد العميل</option>
                <option value="authorization">إقرار وتفويض العميل</option>
                <option value="invoice">فاتورة العميل</option>
                <option value="general_invoice">فاتورة عامة</option>
              </select>
            </div>
          )}

          {/* General invoice inputs */}
          {docSelectedClient && docType === 'general_invoice' && (
            <div className="mb-5 animate-in fade-in duration-300 space-y-3 p-4 bg-gold/5 rounded-2xl border border-gold/20">
              <div>
                <label className="block text-[12px] font-bold text-brand dark:text-white mb-2">المبلغ (ر.س)</label>
                <input
                  type="number"
                  inputMode="decimal"
                  value={generalInvAmount}
                  onChange={(e) => setGeneralInvAmount(e.target.value)}
                  placeholder="0.00"
                  className="w-full p-2.5 rounded-[12px] border border-gold/30 text-[13px] focus:border-gold focus:ring-1 focus:ring-gold/30 outline-none bg-white dark:bg-[#06010a] dark:text-white"
                />
                {generalInvAmount && Number(generalInvAmount) > 0 && (
                  <p className="text-[11px] text-muted mt-1">القيمة: <span className="font-bold text-brand dark:text-gold">{formatAmount(Number(generalInvAmount))} ر.س</span></p>
                )}
              </div>
              <div>
                <label className="block text-[12px] font-bold text-brand dark:text-white mb-2">وذلك مقابل</label>
                <textarea
                  value={generalInvReason}
                  onChange={(e) => setGeneralInvReason(e.target.value)}
                  placeholder="اكتب سبب الفاتورة هنا..."
                  rows={3}
                  className="w-full p-2.5 rounded-[12px] border border-gold/30 text-[13px] focus:border-gold focus:ring-1 focus:ring-gold/30 outline-none bg-white dark:bg-[#06010a] dark:text-white resize-none"
                />
              </div>
            </div>
          )}

          {/* Step 3: Documents List & Actions */}
          {docSelectedClient && docType && (
            <div className="animate-in fade-in duration-300 space-y-4">
              <div className="p-4 bg-gray-50 dark:bg-white/5 rounded-2xl border border-gold/10">
                <p className="text-xs text-muted mb-1">العميل: <span className="font-bold text-brand dark:text-white">{selectedClient?.name || selectedClient?.full_name}</span></p>
                <p className="text-xs text-muted">المستند: <span className="font-bold text-brand dark:text-white">
                  {docType === 'receipt' ? 'إفادة باستلام الطلب' : docType === 'contract' ? 'عقد العميل' : docType === 'authorization' ? 'إقرار وتفويض العميل' : docType === 'general_invoice' ? 'فاتورة عامة' : 'فاتورة العميل'}
                </span></p>
                <p className="text-xs text-muted mt-1">عدد المستندات: <span className="font-bold text-brand dark:text-white">{docs.length}</span></p>
              </div>

              {docs.length === 0 ? (
                <div className="text-center py-6 text-sm text-muted">
                  <AlertCircle size={24} className="mx-auto mb-2 text-gold/50" />
                  {docType === 'general_invoice' ? 'الرجاء إدخال المبلغ والسبب أعلاه لتجهيز الفاتورة' : 'لا يوجد مستندات من هذا النوع لهذا العميل'}
                </div>
              ) : (
                <div className="space-y-3">
                  {docs.map((doc) => {
                    const isDownloadLoading = activeDocAction === `download-${doc.id}`;
                    const isPrintLoading = activeDocAction === `print-${doc.id}`;
                    const isSendLoading = activeDocAction === `send-${doc.id}`;
                    const isEmailOpen = docEmailDocId === doc.id;

                    return (
                    <div key={doc.id} className="p-3 bg-white dark:bg-[#12031a] rounded-xl border border-gold/20 space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] text-muted">{new Date(doc.date).toLocaleDateString('ar-SA')}</span>
                        <span className="text-[12px] font-bold text-brand dark:text-white">{doc.label}</span>
                      </div>
                      <div className="grid grid-cols-3 gap-2">
                        <button
                          type="button"
                          onClick={() => handleDownloadDoc(doc)}
                          disabled={!!activeDocAction}
                          className="flex items-center justify-center gap-1 p-2 rounded-lg bg-brand text-gold font-bold text-[10px] hover:bg-brand/90 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          <Download size={13} />
                          {isDownloadLoading ? 'جاري...' : 'تحميل'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handlePrintDoc(doc)}
                          disabled={!!activeDocAction}
                          className="flex items-center justify-center gap-1 p-2 rounded-lg bg-white dark:bg-[#06010a] text-brand dark:text-white font-bold text-[10px] border border-gold/30 hover:bg-gold/5 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          <Printer size={13} />
                          {isPrintLoading ? 'جاري...' : 'طباعة'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setDocEmailDocId(isEmailOpen ? null : doc.id);
                            setDocEmailTarget('');
                            setDocEmailAddress('');
                          }}
                          disabled={!!activeDocAction}
                          className={`flex items-center justify-center gap-1 p-2 rounded-lg font-bold text-[10px] transition-all disabled:opacity-50 disabled:cursor-not-allowed ${isEmailOpen ? 'bg-gold text-brand' : 'bg-white dark:bg-[#06010a] text-brand dark:text-white border border-gold/30 hover:bg-gold/5'}`}
                        >
                          <Mail size={13} />
                          {isSendLoading ? 'جاري...' : 'إرسال'}
                        </button>
                      </div>

                      {/* Email Options */}
                      {isEmailOpen && (
                        <div className="animate-in fade-in duration-300 space-y-3 p-3 bg-gold/5 rounded-xl border border-gold/20">
                          <div>
                            <label className="block text-[11px] font-bold text-brand dark:text-white mb-1.5">إرسال إلى</label>
                            <div className="flex gap-2">
                              <button
                                type="button"
                                onClick={() => { setDocEmailTarget('admin'); setDocEmailAddress(authUser?.email || ''); }}
                                className={`flex-1 p-2 rounded-lg text-[10px] font-bold border transition-all ${docEmailTarget === 'admin' ? 'bg-brand text-gold border-brand' : 'bg-white dark:bg-[#06010a] text-brand dark:text-white border-gold/30'}`}
                              >
                                بريد الإدارة
                              </button>
                              <button
                                type="button"
                                onClick={() => { setDocEmailTarget('client'); setDocEmailAddress(selectedClient?.email || ''); }}
                                className={`flex-1 p-2 rounded-lg text-[10px] font-bold border transition-all ${docEmailTarget === 'client' ? 'bg-brand text-gold border-brand' : 'bg-white dark:bg-[#06010a] text-brand dark:text-white border-gold/30'}`}
                              >
                                بريد العميل
                              </button>
                            </div>
                          </div>
                          {docEmailTarget && (
                            <div className="animate-in fade-in duration-200">
                              <input
                                type="email"
                                value={docEmailAddress}
                                onChange={(e) => setDocEmailAddress(e.target.value)}
                                placeholder="example@email.com"
                                className="w-full p-2 rounded-lg border border-gold/30 text-[12px] focus:border-gold outline-none bg-white dark:bg-[#06010a] dark:text-white text-left"
                                dir="ltr"
                              />
                              <button
                                type="button"
                                onClick={() => handleSendEmail(doc)}
                                disabled={!!activeDocAction}
                                className="mt-2 w-full flex items-center justify-center gap-1.5 p-2 rounded-lg bg-gold text-brand font-bold text-[11px] hover:bg-gold/90 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                              >
                                <Mail size={14} />
                                {isSendLoading ? 'جاري تجهيز الرابط...' : 'إرسال المستند'}
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )})}
                </div>
              )}
            </div>
          )}
        </Card>
      </div>
    );
  };

  // ==================== CLIENT FILE (unified mobile & desktop) ====================
  useEffect(() => {
    if (!selectedUser) { setClientFileTab('profile'); setClientLastMessage(null); return; }
    // Only query chat if user has a real uuid id (not a synthetic or empty id)
    const idStr = String(selectedUser.id || '');
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(idStr);
    if (!isUuid) {
      setClientLastMessage(null);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const { supabase } = await import('@/integrations/supabase/client');
        const { data, error } = await supabase.from('chat_messages')
          .select('content,created_at')
          .or(`sender_id.eq.${selectedUser.id},receiver_id.eq.${selectedUser.id}`)
          .order('created_at', { ascending: false }).limit(1).maybeSingle();
        if (!cancelled && !error) setClientLastMessage(data as any);
      } catch (e) {
        console.warn('Error fetching client last message:', e);
      }
    })();
    return () => { cancelled = true; };
  }, [selectedUser]);

  const renderClientFile = (u: any) => {
    const userReqs = submissions.filter(s => 
      (s.userId && s.userId === u.id) || 
      (s.user_id && s.user_id === u.id) ||
      (u.national_id && (s.user_national_id === u.national_id || s.data?.nationalId === u.national_id)) ||
      (u.nationalId && (s.user_national_id === u.nationalId || s.data?.nationalId === u.nationalId)) ||
      (u.phone && (s.user_phone === u.phone || s.data?.mobile === u.phone)) ||
      (u.name && s.user_name && s.user_name.trim() === u.name.trim())
    );
    const userContracts = contracts.filter(c => 
      c.user_id === u.id || 
      userReqs.some(r => r.id === c.submission_id)
    );
    const userInvoices = adminInvoices.filter(inv => 
      inv.user_id === u.id || 
      userReqs.some(r => r.id === inv.submission_id)
    );
    const userNotes = promissoryNotes.filter((n: any) => 
      n.user_id === u.id || 
      userReqs.some(r => r.id === n.submission_id)
    );
    const currentStatus = userReqs[0]?.status;
    const tabs: Array<{ id: typeof clientFileTab; label: string; count?: number }> = [
      { id: 'profile', label: 'بيانات العميل' },
      { id: 'requests', label: 'الطلبات', count: userReqs.length },
      { id: 'contracts', label: 'العقود', count: userContracts.length },
      { id: 'invoices', label: 'الفواتير', count: userInvoices.length },
      { id: 'promissory', label: 'سندات الأمر', count: userNotes.length },
      { id: 'chat', label: 'المحادثات' },
      { id: 'activity', label: 'النشاطات' },
    ];
    const activity = [
      ...userReqs.map(s => ({ t: s.created_at || s.timestamp, kind: 'طلب', label: `${getRequestTypeLabel(s.type)} — ${getStatusLabel(s.status)}` })),
      ...userContracts.map(c => ({ t: c.created_at, kind: 'عقد', label: c.signed_at ? 'عقد موقّع' : 'عقد بانتظار التوقيع' })),
      ...userInvoices.map(inv => ({ t: inv.created_at, kind: 'فاتورة', label: `${formatAmount(inv.amount)} ر.س — ${inv.status === 'paid' ? 'مسددة' : 'بانتظار السداد'}` })),
      ...userNotes.map((n: any) => ({ t: n.created_at, kind: 'سند أمر', label: `${formatAmount(Number(n.amount) || 0)} ر.س` })),
    ].filter(a => a.t).sort((a,b) => new Date(b.t).getTime() - new Date(a.t).getTime());

    return (
      <div className="fixed inset-0 z-[250] bg-[#F5F4FA] dark:bg-[#06010a] flex flex-col font-['Tajawal']" dir="rtl">
        {/* Header with back */}
        <header className="bg-brand text-white sticky top-0 z-10 shadow-lg shrink-0">
          <div className="px-3 sm:px-5 h-14 sm:h-16 flex items-center justify-between">
            <div className="flex items-center gap-2 sm:gap-3 min-w-0">
              <button onClick={() => setSelectedUser(null)}
                className="w-10 h-10 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center text-white shrink-0" title="رجوع">
                <ChevronRight size={20} />
              </button>
              <div className="min-w-0">
                <div className="text-[10px] text-gold/70 font-bold">ملف العميل</div>
                <h1 className="text-sm sm:text-base font-black truncate">{u.name || 'عميل'}</h1>
              </div>
            </div>
            <button onClick={() => setSelectedUser(null)} className="w-10 h-10 rounded-xl hover:bg-white/10 flex items-center justify-center text-white shrink-0">
              <X size={20} />
            </button>
          </div>
          {/* Summary strip */}
          <div className="px-3 sm:px-5 pb-3 grid grid-cols-2 sm:grid-cols-4 gap-2 text-[10px] sm:text-xs">
            <div className="bg-white/10 rounded-lg px-2 py-1.5"><div className="text-gold/70">رقم الملف</div><div className="font-bold font-mono">{u.file_number || u.fileNumber || '---'}</div></div>
            <div className="bg-white/10 rounded-lg px-2 py-1.5"><div className="text-gold/70">رقم الجوال</div><div className="font-bold font-mono" dir="ltr" style={{textAlign:'right'}}>{u.phone || u.mobile || '---'}</div></div>
            <div className="bg-white/10 rounded-lg px-2 py-1.5"><div className="text-gold/70">حالة العميل</div><div className="font-bold">{currentStatus ? getStatusLabel(currentStatus) : (userReqs.length ? '—' : 'بدون طلبات')}</div></div>
            <div className="bg-white/10 rounded-lg px-2 py-1.5"><div className="text-gold/70">نوع العميل</div><div className="font-bold">{u.role === 'admin' ? 'مدير' : 'عميل'}</div></div>
          </div>
          {/* Tabs */}
          <div className="flex gap-1 overflow-x-auto no-scrollbar px-3 sm:px-5 bg-brand/95">
            {tabs.map(t => (
              <button key={t.id} onClick={() => setClientFileTab(t.id)}
                className={`shrink-0 h-11 px-3 text-[12px] font-bold border-b-2 transition-all ${clientFileTab === t.id ? 'border-gold text-gold' : 'border-transparent text-white/70 hover:text-white'}`}>
                {t.label}{typeof t.count === 'number' ? ` (${t.count})` : ''}
              </button>
            ))}
          </div>
        </header>

        {/* Body */}
        <main className="flex-1 overflow-y-auto p-3 sm:p-5 pb-24 sm:pb-8 max-w-5xl w-full mx-auto">
          {clientFileTab === 'profile' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <InfoItem icon={<Hash size={14} />} label="رقم الملف" value={u.file_number || u.fileNumber} />
              <InfoItem icon={<Users size={14} />} label="اسم العميل" value={u.name} isBold />
              <InfoItem icon={<IdCard size={14} />} label="رقم الهوية" value={u.national_id || u.nationalId} isLtr />
              <InfoItem icon={<Phone size={14} />} label="رقم الجوال" value={u.phone || u.mobile} isLtr />
              <InfoItem icon={<Mail size={14} />} label="البريد الإلكتروني" value={u.email} isLtr />
              <InfoItem icon={<CheckCircle size={14} />} label="حالة العميل" value={currentStatus ? getStatusLabel(currentStatus) : (userReqs.length ? '—' : 'بدون طلبات')} />
              <InfoItem icon={<Briefcase size={14} />} label="نوع العميل" value={u.role === 'admin' ? 'مدير' : 'عميل'} />
              <InfoItem icon={<Calendar size={14} />} label="تاريخ إنشاء الملف" value={u.created_at ? new Date(u.created_at).toLocaleDateString('ar-SA') : '---'} />
            </div>
          )}

          {clientFileTab === 'requests' && (
            <div className="space-y-2">
              {userReqs.length === 0 && <div className="p-8 text-center text-xs text-muted rounded-xl bg-white dark:bg-[#12031a] border border-gold/10">لا توجد طلبات لهذا العميل</div>}
              {userReqs.map(s => (
                <div key={s.id} className="rounded-2xl bg-white dark:bg-[#12031a] border border-gold/10 p-3">
                  <div className="flex items-center justify-between mb-2">
                    <div className="text-xs font-bold text-brand dark:text-white">{getRequestTypeLabel(s.type)}</div>
                    {mobileStatusBadge(s.status)}
                  </div>
                  <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[10px] mb-2">
                    <div><span className="text-muted">رقم الطلب:</span> <span className="font-mono text-brand dark:text-gray-300">{String(s.id).slice(0,12)}</span></div>
                    <div><span className="text-muted">التاريخ:</span> <span className="text-muted">{s.created_at ? new Date(s.created_at).toLocaleDateString('ar-SA') : '---'}</span></div>
                  </div>
                  <button onClick={() => { setSelectedSubmission(s); fetchSubmissionHistory(s.id); }}
                    className="w-full h-10 rounded-xl bg-brand text-gold text-xs font-bold flex items-center justify-center gap-2 active:scale-95">
                    <Eye size={14} /> عرض التفاصيل
                  </button>
                </div>
              ))}
            </div>
          )}

          {clientFileTab === 'contracts' && (
            <div className="space-y-2">
              {userContracts.length === 0 && <div className="p-8 text-center text-xs text-muted rounded-xl bg-white dark:bg-[#12031a] border border-gold/10">لا توجد عقود</div>}
              {userContracts.map(c => (
                <div key={c.id} className="rounded-2xl bg-white dark:bg-[#12031a] border border-gold/10 p-3">
                  <div className="flex items-center justify-between mb-2">
                    <div className="text-xs font-bold text-brand dark:text-white">{c.type || 'عقد خدمة'}</div>
                    <span className={`text-[9px] font-bold px-2 py-0.5 rounded-full border ${c.signed_at ? 'bg-emerald-50 text-emerald-600 border-emerald-100' : 'bg-amber-50 text-amber-600 border-amber-100'}`}>{c.signed_at ? 'موقّع' : 'بانتظار التوقيع'}</span>
                  </div>
                  <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[10px] mb-2">
                    <div><span className="text-muted">رقم العقد:</span> <span className="font-mono text-brand dark:text-gray-300">{String(c.id).slice(0,12)}</span></div>
                    <div><span className="text-muted">التاريخ:</span> <span className="text-muted">{c.created_at ? new Date(c.created_at).toLocaleDateString('ar-SA') : '---'}</span></div>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <button onClick={() => setSelectedContract(c)} className="h-10 rounded-xl bg-brand text-gold text-[11px] font-bold flex items-center justify-center gap-1 active:scale-95"><Eye size={13} /> عرض</button>
                    <button onClick={() => { setSelectedContract(c); setAutoPrint(true); }} className="h-10 rounded-xl bg-gold/10 text-gold text-[11px] font-bold flex items-center justify-center gap-1 active:scale-95"><Download size={13} /> تحميل</button>
                    <button onClick={() => { setSelectedContract(c); setAutoPrint(true); }} className="h-10 rounded-xl bg-gold/10 text-gold text-[11px] font-bold flex items-center justify-center gap-1 active:scale-95"><Printer size={13} /> طباعة</button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {clientFileTab === 'invoices' && (
            <div className="space-y-2">
              {userInvoices.length === 0 && <div className="p-8 text-center text-xs text-muted rounded-xl bg-white dark:bg-[#12031a] border border-gold/10">لا توجد فواتير</div>}
              {userInvoices.map(inv => (
                <div key={inv.id} className="rounded-2xl bg-white dark:bg-[#12031a] border border-gold/10 p-3">
                  <div className="flex items-center justify-between mb-2">
                    <div className="text-xs font-bold text-brand dark:text-white">{formatAmount(inv.amount)} ر.س</div>
                    <span className={`text-[9px] font-bold px-2 py-0.5 rounded-full border ${inv.status === 'paid' ? 'bg-emerald-50 text-emerald-600 border-emerald-100' : 'bg-amber-50 text-amber-600 border-amber-100'}`}>{inv.status === 'paid' ? 'مسددة' : 'بانتظار السداد'}</span>
                  </div>
                  <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[10px] mb-2">
                    <div><span className="text-muted">رقم الفاتورة:</span> <span className="font-mono text-brand dark:text-gray-300">{String(inv.id).slice(0,12)}</span></div>
                    <div><span className="text-muted">التاريخ:</span> <span className="text-muted">{inv.created_at ? new Date(inv.created_at).toLocaleDateString('ar-SA') : '---'}</span></div>
                  </div>
                  <button onClick={() => window.open(`#/invoice/${inv.submission_id}`, '_blank')}
                    className="w-full h-10 rounded-xl bg-brand text-gold text-xs font-bold flex items-center justify-center gap-2 active:scale-95">
                    <Eye size={14} /> عرض الفاتورة
                  </button>
                </div>
              ))}
            </div>
          )}

          {clientFileTab === 'promissory' && (
            <div className="space-y-2">
              {userNotes.length === 0 && <div className="p-8 text-center text-xs text-muted rounded-xl bg-white dark:bg-[#12031a] border border-gold/10">لا توجد سندات أمر</div>}
              {userNotes.map((n: any) => (
                <div key={n.id} className="rounded-2xl bg-white dark:bg-[#12031a] border border-gold/10 p-3">
                  <div className="flex items-center justify-between mb-2">
                    <div className="text-xs font-bold text-brand dark:text-white">{formatAmount(Number(n.amount) || 0)} ر.س</div>
                    <span className={`text-[9px] font-bold px-2 py-0.5 rounded-full border ${n.signed_at ? 'bg-emerald-50 text-emerald-600 border-emerald-100' : 'bg-amber-50 text-amber-600 border-amber-100'}`}>{n.signed_at ? 'موقّع' : 'بانتظار التوقيع'}</span>
                  </div>
                  <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[10px] mb-2">
                    <div><span className="text-muted">رقم السند:</span> <span className="font-mono text-brand dark:text-gray-300">{String(n.id).slice(0,12)}</span></div>
                    <div><span className="text-muted">التاريخ:</span> <span className="text-muted">{n.created_at ? new Date(n.created_at).toLocaleDateString('ar-SA') : '---'}</span></div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button onClick={() => window.open(`#/promissory/${n.id}`, '_blank')} className="h-10 rounded-xl bg-brand text-gold text-[11px] font-bold flex items-center justify-center gap-1 active:scale-95"><Eye size={13} /> عرض</button>
                    <button onClick={() => window.open(`#/promissory/${n.id}?print=1`, '_blank')} className="h-10 rounded-xl bg-gold/10 text-gold text-[11px] font-bold flex items-center justify-center gap-1 active:scale-95"><Download size={13} /> تحميل</button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {clientFileTab === 'chat' && (
            <div className="rounded-2xl bg-white dark:bg-[#12031a] border border-gold/10 p-4 space-y-3">
              {clientLastMessage ? (
                <>
                  <div className="text-[10px] text-muted">آخر رسالة</div>
                  <div className="text-sm text-brand dark:text-white line-clamp-3">{clientLastMessage.content}</div>
                  <div className="text-[10px] text-muted">{new Date(clientLastMessage.created_at).toLocaleString('ar-SA')}</div>
                  <div className="flex items-center gap-2">
                    <span className="text-[9px] font-bold px-2 py-0.5 rounded-full border bg-emerald-50 text-emerald-600 border-emerald-100">نشطة</span>
                  </div>
                </>
              ) : (
                <div className="text-xs text-muted text-center py-4">لا توجد محادثات سابقة</div>
              )}
              <button onClick={() => { setChatTargetUser({ id: u.id, name: u.name || 'عميل' }); setIsChatOpen(true); }}
                className="w-full h-11 rounded-xl bg-brand text-gold text-sm font-bold flex items-center justify-center gap-2 active:scale-95">
                <MessageCircle size={16} /> فتح المحادثة
              </button>
            </div>
          )}

          {clientFileTab === 'activity' && (
            <div className="rounded-2xl bg-white dark:bg-[#12031a] border border-gold/10 overflow-hidden divide-y divide-gold/5">
              {activity.length === 0 && <div className="p-8 text-center text-xs text-muted">لا يوجد نشاط مسجّل</div>}
              {activity.map((a, i) => (
                <div key={i} className="p-3 flex items-start gap-3">
                  <div className="w-9 h-9 rounded-xl bg-gold/10 text-gold flex items-center justify-center shrink-0"><History size={16} /></div>
                  <div className="flex-1 min-w-0">
                    <div className="text-xs font-bold text-brand dark:text-white">{a.kind}</div>
                    <div className="text-[10px] text-muted truncate">{a.label}</div>
                  </div>
                  <div className="text-[9px] text-muted whitespace-nowrap">{new Date(a.t).toLocaleDateString('ar-SA')}</div>
                </div>
              ))}
            </div>
          )}
        </main>
      </div>
    );
  };
  // ==================== END CLIENT FILE ====================

  // ==================== MOBILE-ONLY RENDERERS ====================
  const mobileStatusMap = {
    new: 'pending',
    processing: 'processing',
    signature: 'executing',
    completed: 'completed',
    stopped: 'rejected',
  } as const;

  const mobileRequestsFiltered = useMemo(() => {
    const status = mobileStatusMap[mobileReqFilter];
    // "signature" also surfaces unsigned contracts as bucket
    if (mobileReqFilter === 'signature') {
      const withUnsignedContract = new Set(contracts.filter(c => !c.signed_at).map(c => c.submission_id));
      return submissions.filter(s => s.status === status || withUnsignedContract.has(s.id));
    }
    return submissions.filter(s => s.status === status);
  }, [submissions, contracts, mobileReqFilter]);

  const recentActivity = useMemo(() => {
    const items = [
      ...submissions.map(s => ({ kind: 'طلب', name: s.user_name || 'عميل', date: s.created_at || s.timestamp, meta: getRequestTypeLabel(s.type), id: s.id })),
      ...contracts.map(c => ({ kind: 'عقد', name: c.user_name || 'عميل', date: c.created_at, meta: c.signed_at ? 'موقع' : 'بانتظار التوقيع', id: c.id })),
      ...adminInvoices.map(inv => ({ kind: 'فاتورة', name: inv.user_name || 'عميل', date: inv.created_at, meta: `${formatAmount(inv.amount)} ر.س`, id: inv.id })),
    ].filter(x => x.date);
    items.sort((a,b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    return items.slice(0, 5);
  }, [submissions, contracts, adminInvoices]);

  const todaySummary = useMemo(() => {
    const isToday = (d: string) => d && new Date(d).toDateString() === new Date().toDateString();
    return {
      requests: submissions.filter(s => isToday(s.created_at || s.timestamp)).length,
      newClients: users.filter(u => isToday(u.created_at)).length,
      pendingDocs: contracts.filter(c => !c.signed_at).length,
    };
  }, [submissions, users, contracts]);

  const renderMobileHome = () => (
    <div className="p-4 space-y-5 pb-28" dir="rtl">
      {/* Today Summary */}
      <div className="rounded-2xl bg-gradient-to-br from-brand to-[#3b0a4d] text-white p-4 shadow-lg">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-black text-gold">ملخص اليوم</h3>
          <Calendar size={16} className="text-gold/70" />
        </div>
        <div className="grid grid-cols-3 gap-2 text-center">
          <div><div className="text-2xl font-black text-gold">{todaySummary.requests}</div><div className="text-[10px] text-white/70 mt-1">طلبات اليوم</div></div>
          <div><div className="text-2xl font-black text-gold">{todaySummary.newClients}</div><div className="text-[10px] text-white/70 mt-1">عملاء جدد</div></div>
          <div><div className="text-2xl font-black text-gold">{todaySummary.pendingDocs}</div><div className="text-[10px] text-white/70 mt-1">مستندات معلّقة</div></div>
        </div>
      </div>

      {/* Top 4 KPIs */}
      <div>
        <h3 className="text-sm font-bold text-brand dark:text-white mb-3 flex items-center gap-2"><TrendingUp size={16} className="text-gold" /> أهم المؤشرات</h3>
        <div className="grid grid-cols-2 gap-3">
          {[
            { label: 'إجمالي الطلبات', value: stats.totalRequests, color: 'from-blue-500/10 to-blue-500/5', text: 'text-blue-600', icon: <FileText size={18} /> },
            { label: 'قيد المعالجة', value: stats.processing + stats.executing, color: 'from-amber-500/10 to-amber-500/5', text: 'text-amber-600', icon: <RefreshCw size={18} /> },
            { label: 'مكتملة', value: stats.completed, color: 'from-emerald-500/10 to-emerald-500/5', text: 'text-emerald-600', icon: <CheckCircle size={18} /> },
            { label: 'إجمالي العملاء', value: stats.totalUsers, color: 'from-purple-500/10 to-purple-500/5', text: 'text-purple-600', icon: <Users size={18} /> },
          ].map((k, i) => (
            <div key={i} className={`rounded-2xl p-3 bg-gradient-to-br ${k.color} border border-gold/10 bg-white dark:bg-[#12031a]`}>
              <div className={`w-9 h-9 rounded-xl bg-white dark:bg-white/5 flex items-center justify-center ${k.text} mb-2`}>{k.icon}</div>
              <div className="text-[11px] text-muted font-bold">{k.label}</div>
              <div className="text-xl font-black text-brand dark:text-white mt-1">{formatAmount(k.value)}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Recent activity */}
      <div>
        <h3 className="text-sm font-bold text-brand dark:text-white mb-3 flex items-center gap-2"><History size={16} className="text-gold" /> آخر النشاطات</h3>
        <div className="rounded-2xl bg-white dark:bg-[#12031a] border border-gold/10 divide-y divide-gold/5 overflow-hidden">
          {recentActivity.length === 0 && <div className="p-6 text-center text-xs text-muted">لا يوجد نشاط حديث</div>}
          {recentActivity.map((a, i) => (
            <div key={i} className="p-3 flex items-center gap-3">
              <div className="w-9 h-9 rounded-full bg-brand text-gold flex items-center justify-center font-bold text-xs shrink-0">{a.name[0]}</div>
              <div className="flex-1 min-w-0">
                <div className="text-xs font-bold text-brand dark:text-white truncate">{a.name}</div>
                <div className="text-[10px] text-muted truncate">{a.kind} • {a.meta}</div>
              </div>
              <div className="text-[9px] text-muted whitespace-nowrap">{new Date(a.date).toLocaleDateString('ar-SA')}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Quick actions */}
      <div>
        <h3 className="text-sm font-bold text-brand dark:text-white mb-3 flex items-center gap-2"><ArrowUpRight size={16} className="text-gold" /> إجراءات سريعة</h3>
        <div className="grid grid-cols-2 gap-3">
          <button onClick={() => setActiveTab('open_request')} className="rounded-2xl bg-brand text-gold p-4 flex flex-col items-center gap-2 shadow-md active:scale-95 transition-all">
            <FileText size={22} /><span className="text-xs font-bold">طلب جديد</span>
          </button>
          <button onClick={() => setActiveTab('mobile_requests')} className="rounded-2xl bg-white dark:bg-[#12031a] text-brand dark:text-gold p-4 flex flex-col items-center gap-2 border border-gold/20 active:scale-95 transition-all">
            <FolderOpen size={22} /><span className="text-xs font-bold">عرض الطلبات</span>
          </button>
          <button onClick={() => setActiveTab('clients')} className="rounded-2xl bg-white dark:bg-[#12031a] text-brand dark:text-gold p-4 flex flex-col items-center gap-2 border border-gold/20 active:scale-95 transition-all">
            <Users size={22} /><span className="text-xs font-bold">العملاء</span>
          </button>
          <button onClick={() => setIsChatOpen(true)} className="relative rounded-2xl bg-white dark:bg-[#12031a] text-brand dark:text-gold p-4 flex flex-col items-center gap-2 border border-gold/20 active:scale-95 transition-all">
            <MessageCircle size={22} /><span className="text-xs font-bold">المحادثات</span>
            {unreadChatCount > 0 && <span className="absolute top-2 left-2 min-w-[18px] h-[18px] rounded-full bg-red-500 text-white text-[9px] font-bold flex items-center justify-center px-1">{unreadChatCount}</span>}
          </button>
        </div>
      </div>
    </div>
  );

  const mobileStatusBadge = (status: string) => {
    const map: Record<string, { label: string; cls: string }> = {
      pending: { label: 'جديد', cls: 'bg-blue-50 text-blue-600 border-blue-100' },
      processing: { label: 'تحت الإجراء', cls: 'bg-indigo-50 text-indigo-600 border-indigo-100' },
      executing: { label: 'قيد التنفيذ', cls: 'bg-amber-50 text-amber-600 border-amber-100' },
      completed: { label: 'مكتمل', cls: 'bg-emerald-50 text-emerald-600 border-emerald-100' },
      rejected: { label: 'متوقف', cls: 'bg-rose-50 text-rose-600 border-rose-100' },
    };
    const m = map[status] || { label: status, cls: 'bg-gray-50 text-gray-600 border-gray-100' };
    return <span className={`text-[9px] font-bold px-2 py-0.5 rounded-full border ${m.cls}`}>{m.label}</span>;
  };

  const renderMobileRequests = () => {
    const chips: Array<{ id: typeof mobileReqFilter; label: string }> = [
      { id: 'new', label: 'جديدة' },
      { id: 'processing', label: 'قيد المعالجة' },
      { id: 'signature', label: 'بانتظار التوقيع' },
      { id: 'completed', label: 'مكتملة' },
      { id: 'stopped', label: 'متوقفة' },
    ];
    return (
      <div className="p-3 pb-28 space-y-3" dir="rtl">
        <div className="flex gap-2 overflow-x-auto pb-1 -mx-3 px-3 no-scrollbar">
          {chips.map(c => (
            <button key={c.id} onClick={() => setMobileReqFilter(c.id)}
              className={`whitespace-nowrap px-3 py-1.5 rounded-full text-[11px] font-bold border transition-all shrink-0 ${mobileReqFilter === c.id ? 'bg-brand text-gold border-brand' : 'bg-white dark:bg-[#12031a] text-brand dark:text-gray-300 border-gold/20'}`}>
              {c.label}
            </button>
          ))}
        </div>
        <div className="space-y-2">
          {mobileRequestsFiltered.length === 0 && <div className="p-8 text-center text-xs text-muted">لا توجد طلبات في هذه الحالة</div>}
          {mobileRequestsFiltered.map(s => (
            <div key={s.id} className="rounded-2xl bg-white dark:bg-[#12031a] border border-gold/10 p-3">
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="w-8 h-8 rounded-full bg-brand text-gold flex items-center justify-center font-bold text-xs shrink-0">{(s.user_name || '؟')[0]}</div>
                  <div className="text-xs font-bold text-brand dark:text-white truncate">{s.user_name || 'عميل'}</div>
                </div>
                {mobileStatusBadge(s.status)}
              </div>
              <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[10px] mb-2">
                <div><span className="text-muted">رقم الطلب:</span> <span className="font-mono text-brand dark:text-gray-300">{String(s.id).slice(0,10)}</span></div>
                <div><span className="text-muted">النوع:</span> <span className="text-brand dark:text-gray-300">{getRequestTypeLabel(s.type)}</span></div>
                <div className="col-span-2"><span className="text-muted">التاريخ:</span> <span className="text-muted">{s.created_at ? new Date(s.created_at).toLocaleDateString('ar-SA') : '---'}</span></div>
              </div>
              <button onClick={() => { setSelectedSubmission(s); fetchSubmissionHistory(s.id); }}
                className="w-full h-10 rounded-xl bg-brand text-gold text-xs font-bold flex items-center justify-center gap-2 active:scale-95 transition-all">
                <Eye size={14} /> فتح الطلب
              </button>
            </div>
          ))}
        </div>
      </div>
    );
  };

  const renderMobileClients = () => (
    <div className="p-3 pb-28 space-y-3" dir="rtl">
      <div className="relative">
        <Search className="absolute right-3 top-1/2 -translate-y-1/2 text-muted" size={16} />
        <input type="text" placeholder="بحث باسم العميل أو رقم الجوال..."
          value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)}
          className="w-full pr-9 pl-3 h-11 bg-white dark:bg-[#12031a] border border-gold/20 rounded-xl text-[15px] focus:border-gold outline-none" />
      </div>
      <div className="rounded-2xl bg-white dark:bg-[#12031a] border border-gold/10 divide-y divide-gold/5 overflow-hidden">
        {filteredUsers.length === 0 && <div className="p-8 text-center text-xs text-muted">لا يوجد عملاء</div>}
        {filteredUsers.map(u => (
          <button key={u.id} onClick={() => setSelectedUser(u)}
            className="w-full flex items-center gap-3 p-3 active:bg-gold/5 transition-colors text-right">
            <div className="w-10 h-10 rounded-full bg-brand text-gold flex items-center justify-center font-bold text-sm shrink-0">{(u.name || '؟')[0]}</div>
            <div className="min-w-0 flex-1">
              <div className="text-sm font-bold text-brand dark:text-white truncate">{u.name || '---'}</div>
              <div className="text-[11px] font-mono text-muted mt-0.5" dir="ltr" style={{ textAlign: 'right' }}>{u.phone || u.mobile || '---'}</div>
            </div>
            <ChevronLeft size={18} className="text-muted shrink-0" />
          </button>
        ))}
      </div>
    </div>
  );



  const renderMobileDocuments = () => {
    const items: Array<{ kind: string; date: string; open: () => void; badge: React.JSX.Element; title: string; sub: string; }> = [];
    if (mobileDocFilter === 'all' || mobileDocFilter === 'contracts') {
      contracts.forEach(c => items.push({
        kind: 'عقد', date: c.created_at, title: c.user_name || 'عميل', sub: `رقم العقد: ${String(c.id).slice(0,10)}`,
        badge: <span className={`text-[9px] font-bold px-2 py-0.5 rounded-full border ${c.signed_at ? 'bg-emerald-50 text-emerald-600 border-emerald-100' : 'bg-amber-50 text-amber-600 border-amber-100'}`}>{c.signed_at ? 'موقع' : 'بانتظار التوقيع'}</span>,
        open: () => setSelectedContract(c),
      }));
    }
    if (mobileDocFilter === 'all' || mobileDocFilter === 'invoices') {
      adminInvoices.forEach(inv => items.push({
        kind: 'فاتورة', date: inv.created_at, title: inv.user_name || 'عميل', sub: `${formatAmount(inv.amount)} ر.س`,
        badge: <span className={`text-[9px] font-bold px-2 py-0.5 rounded-full border ${inv.status === 'paid' ? 'bg-emerald-50 text-emerald-600 border-emerald-100' : 'bg-amber-50 text-amber-600 border-amber-100'}`}>{inv.status === 'paid' ? 'مسددة' : 'بانتظار السداد'}</span>,
        open: () => window.open(`#/invoice/${inv.submission_id}`, '_blank'),
      }));
    }
    if (mobileDocFilter === 'all' || mobileDocFilter === 'promissory') {
      promissoryNotes.forEach((n: any) => items.push({
        kind: 'سند أمر', date: n.created_at, title: n.user_name || 'عميل', sub: `${formatAmount(Number(n.amount) || 0)} ر.س`,
        badge: <span className={`text-[9px] font-bold px-2 py-0.5 rounded-full border ${n.signed_at ? 'bg-emerald-50 text-emerald-600 border-emerald-100' : 'bg-amber-50 text-amber-600 border-amber-100'}`}>{n.signed_at ? 'موقع' : 'بانتظار التوقيع'}</span>,
        open: () => window.open(`#/promissory/${n.id}`, '_blank'),
      }));
    }
    items.sort((a,b) => new Date(b.date || 0).getTime() - new Date(a.date || 0).getTime());
    const chips: Array<{ id: typeof mobileDocFilter; label: string }> = [
      { id: 'all', label: 'الكل' }, { id: 'contracts', label: 'عقود' }, { id: 'invoices', label: 'فواتير' }, { id: 'promissory', label: 'سندات' },
    ];
    return (
      <div className="p-3 pb-28 space-y-3" dir="rtl">
        <div className="flex gap-2 overflow-x-auto pb-1 -mx-3 px-3 no-scrollbar">
          {chips.map(c => (
            <button key={c.id} onClick={() => setMobileDocFilter(c.id)}
              className={`whitespace-nowrap px-3 py-1.5 rounded-full text-[11px] font-bold border transition-all shrink-0 ${mobileDocFilter === c.id ? 'bg-brand text-gold border-brand' : 'bg-white dark:bg-[#12031a] text-brand dark:text-gray-300 border-gold/20'}`}>
              {c.label}
            </button>
          ))}
        </div>
        <div className="space-y-2">
          {items.length === 0 && <div className="p-8 text-center text-xs text-muted">لا توجد مستندات</div>}
          {items.map((it, i) => (
            <div key={i} className="rounded-2xl bg-white dark:bg-[#12031a] border border-gold/10 p-3">
              <div className="flex items-center justify-between mb-1.5">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-gold/10 text-gold flex items-center justify-center shrink-0"><FileText size={16} /></div>
                  <div className="text-xs font-bold text-brand dark:text-white truncate">{it.title}</div>
                </div>
                {it.badge}
              </div>
              <div className="text-[10px] text-muted mb-2">{it.kind} • {it.sub}</div>
              <button onClick={it.open} className="w-full h-10 rounded-xl bg-brand text-gold text-xs font-bold flex items-center justify-center gap-2 active:scale-95 transition-all">
                <Eye size={14} /> فتح
              </button>
            </div>
          ))}
        </div>
      </div>
    );
  };

  const renderMobileMore = () => {
    const items: Array<{ icon: React.ReactNode; label: string; onClick: () => void; badge?: number; danger?: boolean }> = [
      { icon: <FileSpreadsheet size={18} className="text-gold" />, label: 'إدارة ومعالجة طلبات الإعفاء والجدولة', onClick: () => setActiveTab('waive_rescheduling_management') },
      { icon: <UserCheck size={18} />, label: 'الموظفون', onClick: () => setActiveTab('employees') },
      { icon: <ShieldCheck size={18} />, label: 'الصلاحيات', onClick: () => setActiveTab('permissions') },
      { icon: <TrendingUp size={18} />, label: 'التقارير والإحصائيات', onClick: () => setActiveTab('stats') },
      { icon: <Bell size={18} />, label: 'الإشعارات', onClick: () => setActiveTab('notifications'), badge: adminUnread },
      { icon: <History size={18} />, label: 'سجل العمليات', onClick: () => setActiveTab('audit_log') },
      { icon: <Settings size={18} />, label: 'الإعدادات', onClick: () => setActiveTab('settings') },
      { icon: <Star size={18} />, label: 'التقييمات', onClick: () => setActiveTab('reviews') },
      { icon: <MessageCircle size={18} />, label: 'المحادثات', onClick: () => setIsChatOpen(true), badge: unreadChatCount },
      { icon: <CreditCard size={18} />, label: 'سداد المدفوعات', onClick: () => setActiveTab('payments') },
      { icon: <FileCheck size={18} />, label: 'طلب مستند', onClick: () => setActiveTab('document_request') },
      { icon: <FileText size={18} />, label: 'طلب مفتوح', onClick: () => setActiveTab('open_request') },
      { icon: <FileSpreadsheet size={18} className="text-gold" />, label: 'طلبات الإعفاء من صفحة الهبوط', onClick: () => setActiveTab('guest_waivers') },
      { icon: <RefreshCw size={18} />, label: 'تحديث البيانات', onClick: () => fetchAllData() },
      { icon: <LogOut size={18} />, label: 'تسجيل الخروج', onClick: () => logout(), danger: true },
    ];
    return (
      <div className="p-3 pb-28 space-y-2" dir="rtl">
        <div className="rounded-2xl bg-white dark:bg-[#12031a] border border-gold/10 divide-y divide-gold/5 overflow-hidden">
          {items.map((it, i) => (
            <button key={i} onClick={it.onClick}
              className={`w-full flex items-center gap-3 p-4 active:bg-gold/5 transition-colors ${it.danger ? 'text-rose-600' : 'text-brand dark:text-white'}`}>
              <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${it.danger ? 'bg-rose-50 text-rose-600' : 'bg-gold/10 text-gold'}`}>{it.icon}</div>
              <span className="flex-1 text-right text-sm font-bold">{it.label}</span>
              {it.badge ? <span className="min-w-[20px] h-5 rounded-full bg-red-500 text-white text-[10px] font-bold flex items-center justify-center px-1.5">{it.badge}</span> : null}
              <ChevronLeft size={16} className="text-muted" />
            </button>
          ))}
        </div>
      </div>
    );
  };

  const renderMobileShell = () => {
    const navs: Array<{ id: DashboardTab; icon: React.ReactNode; label: string; badge?: number }> = [
      { id: 'home', icon: <Home size={20} />, label: 'الرئيسية' },
      { id: 'mobile_requests', icon: <FileText size={20} />, label: 'الطلبات' },
      { id: 'clients', icon: <Users size={20} />, label: 'العملاء' },
      { id: 'mobile_documents', icon: <FolderOpen size={20} />, label: 'المستندات' },
      { id: 'mobile_more', icon: <MoreHorizontal size={20} />, label: 'المزيد', badge: adminUnread + unreadChatCount },
    ];
    let content: React.ReactNode = null;
    if (isLoading) content = <div className="flex flex-col items-center justify-center h-96 gap-3"><div className="w-10 h-10 border-4 border-gold/30 border-t-gold rounded-full animate-spin" /><p className="text-xs text-muted">جاري التحميل...</p></div>;
    else if (activeTab === 'home') content = renderMobileHome();
    else if (activeTab === 'mobile_requests') content = renderMobileRequests();
    else if (activeTab === 'clients') content = renderMobileClients();
    else if (activeTab === 'mobile_documents') content = renderMobileDocuments();
    else if (activeTab === 'mobile_more') content = renderMobileMore();

    const inline = MOBILE_INLINE_TABS.has(activeTab);
    return (
      <>
        {/* Compact mobile header */}
        <header className="bg-brand text-white px-4 h-14 flex items-center justify-between sticky top-0 z-[102] shadow-md">
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-xl bg-white/10 border border-white/10 flex items-center justify-center text-gold"><LayoutDashboard size={18} /></div>
            <h1 className="text-sm font-black tracking-tight">لوحة تحكم الإدارة</h1>
          </div>
          <div className="flex items-center gap-1">
            <button onClick={() => setActiveTab('notifications')} className="relative w-10 h-10 rounded-xl flex items-center justify-center text-gold active:bg-white/10">
              <Bell size={20} />
              {adminUnread > 0 && <span className="absolute top-1 left-1 min-w-[16px] h-4 rounded-full bg-red-500 text-white text-[9px] font-bold flex items-center justify-center px-1">{formatBadge(adminUnread)}</span>}
            </button>
            <button onClick={onClose} className="w-10 h-10 rounded-xl flex items-center justify-center text-white active:bg-white/10"><X size={22} /></button>
          </div>
        </header>

        {/* Content */}
        <main className="flex-1 overflow-y-auto overflow-x-hidden bg-[#F5F4FA] dark:bg-[#06010a]">
          {inline ? content : null}
        </main>

        {/* Bottom nav */}
        <nav className="fixed bottom-0 inset-x-0 z-[103] bg-white dark:bg-[#12031a] border-t border-gold/15 shadow-[0_-4px_20px_rgba(0,0,0,0.08)] pb-[env(safe-area-inset-bottom)]">
          <div className="grid grid-cols-5 h-16">
            {navs.map(n => {
              const active = activeTab === n.id;
              return (
                <button key={n.id} onClick={() => { setActiveTab(n.id); setSearchTerm(''); }}
                  className={`relative flex flex-col items-center justify-center gap-1 transition-all ${active ? 'text-gold' : 'text-muted'}`}>
                  <div className={active ? 'scale-110' : ''}>{n.icon}</div>
                  <span className={`text-[10px] font-bold ${active ? 'text-brand dark:text-gold' : ''}`}>{n.label}</span>
                  {active && <span className="absolute top-0 h-1 w-10 rounded-b-full bg-gold" />}
                  {n.badge ? <span className="absolute top-1 left-1/2 translate-x-3 min-w-[16px] h-4 rounded-full bg-red-500 text-white text-[9px] font-bold flex items-center justify-center px-1">{n.badge > 99 ? '99+' : n.badge}</span> : null}
                </button>
              );
            })}
          </div>
        </nav>
      </>
    );
  };
  // ==================== END MOBILE-ONLY RENDERERS ====================

  const renderHome = () => (
    <div className="space-y-6 md:space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
      {/* قسم ملخص سريع */}
      <div>
        <div className="flex items-center justify-between mb-3.5">
          <h3 className="text-base sm:text-lg font-bold text-brand dark:text-white flex items-center gap-2">
            <TrendingUp size={20} className="text-gold" />
            ملخص سريع لحالة الطلبات
          </h3>
          <span className="text-xs text-muted font-medium">محدّث لحظياً</span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 sm:gap-3 md:gap-4">
          <StatCard 
            icon={<Clock className="text-blue-500" />} 
            label="الطلبات الجديدة" 
            value={submissions.filter(s => s.status === 'pending').length} 
            color="blue" 
            onClick={() => setActiveTab('all_requests')} 
          />
          <StatCard 
            icon={<RefreshCw className="text-indigo-500" />} 
            label="قيد الإجراء والتنفيذ" 
            value={submissions.filter(s => s.status === 'processing' || s.status === 'executing').length} 
            color="indigo" 
            onClick={() => setActiveTab('all_requests')} 
          />
          <StatCard 
            icon={<CheckCircle className="text-emerald-500" />} 
            label="الطلبات المكتملة" 
            value={submissions.filter(s => s.status === 'completed').length} 
            color="emerald" 
            onClick={() => setActiveTab('all_requests')} 
          />
          <StatCard 
            icon={<Briefcase className="text-amber-500" />} 
            label="طلبات الخدمات" 
            value={submissions.filter(s => s.type === 'service_request').length} 
            color="amber" 
            onClick={() => setActiveTab('service_requests')} 
          />
          <StatCard 
            icon={<Users className="text-purple-500" />} 
            label="إجمالي العملاء" 
            value={users.length} 
            color="purple" 
            onClick={() => setActiveTab('clients')} 
          />
          <StatCard 
            icon={<FileSpreadsheet className="text-teal-600" />} 
            label="الإعفاء والجدولة" 
            value={submissions.filter(s => s.type === 'waive_request' || s.type === 'rescheduling_request' || s.type === 'scheduling_request').length} 
            color="brand" 
            onClick={() => setActiveTab('waive_rescheduling_management')} 
          />
        </div>
      </div>

      {/* قسم الإحصائيات العامة */}
      <div>
        <div className="flex items-center justify-between mb-3.5">
          <h3 className="text-base sm:text-lg font-bold text-brand dark:text-white flex items-center gap-2">
            <LayoutDashboard size={20} className="text-gold" />
            المؤشرات العامة للنظام
          </h3>
          <button 
            onClick={() => setActiveTab('stats')} 
            className="text-xs text-gold font-bold hover:underline flex items-center gap-1"
          >
            تقرير الإحصائيات المفصل
            <ChevronLeft size={14} />
          </button>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 sm:gap-3 md:gap-4">
          <StatCard 
            icon={<FolderOpen className="text-brand dark:text-gold" />} 
            label="إجمالي الطلبات" 
            value={submissions.length} 
            color="brand" 
            onClick={() => setActiveTab('all_requests')} 
          />
          <StatCard 
            icon={<PenTool className="text-emerald-600" />} 
            label="إجمالي العقود" 
            value={contracts.length} 
            color="emerald" 
            onClick={() => setActiveTab('contracts')} 
          />
          <StatCard 
            icon={<ScrollText className="text-amber-600" />} 
            label="سندات الأمر" 
            value={promissoryNotes.length} 
            color="amber" 
            onClick={() => setActiveTab('promissory_notes')} 
          />
          <StatCard 
            icon={<CreditCard className="text-blue-600" />} 
            label="إجمالي الفواتير" 
            value={adminInvoices.length} 
            color="blue" 
            onClick={() => setActiveTab('invoices')} 
          />
          <StatCard 
            icon={<CreditCard className="text-teal-600" />} 
            label="إجمالي المدفوعات" 
            value={formatAmount(stats.totalRevenue) + ' ر.س'} 
            color="emerald" 
            onClick={() => setActiveTab('payments')} 
          />
          <StatCard 
            icon={<Bell className="text-rose-500" />} 
            label="التنبيهات الجديدة" 
            value={adminUnread} 
            color="rose" 
            onClick={() => setActiveTab('notifications')} 
          />
        </div>
      </div>

      {/* وصول سريع لأهم الأقسام والعمليات */}
      <div>
        <h3 className="text-base sm:text-lg font-bold text-brand dark:text-white mb-3.5 flex items-center gap-2">
          <SlidersHorizontal size={20} className="text-gold" />
          الوصول السريع للأقسام
        </h3>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
          <MenuCard 
            icon={<FileSpreadsheet size={20} className="text-gold" />}
            label="إدارة الإعفاء والجدولة"
            description="معالجة طلبات الإعفاء والجدولة والاتصال والمتابعة"
            onClick={() => setActiveTab('waive_rescheduling_management')}
            color="brand"
          />
          <MenuCard 
            icon={<Users size={20} className="text-purple-600" />}
            label="سجل العملاء والملفات"
            description="استعراض وتعديل ملفات العملاء والحسابات"
            onClick={() => setActiveTab('clients')}
            color="purple"
            badge={users.length}
          />
          <MenuCard 
            icon={<PenTool size={20} className="text-emerald-600" />}
            label="العقود والمستندات"
            description="إصدار وتوثيق العقود الإلكترونية وإرسالها"
            onClick={() => setActiveTab('contracts')}
            color="emerald"
          />
          <MenuCard 
            icon={<ScrollText size={20} className="text-amber-600" />}
            label="سندات لأمر (نافذ)"
            description="إصدار السندات التنفيذية وتتبع السداد"
            onClick={() => setActiveTab('promissory_notes')}
            color="amber"
          />
        </div>
      </div>

      {/* ملخص أحدث الأنشطة والتنبيهات في الرئيسية */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
        <Card className="p-3.5 sm:p-5">
          <div className="flex items-center justify-between mb-4 pb-2 border-b border-gold/10">
            <h3 className="font-bold text-sm text-brand dark:text-white flex items-center gap-2">
              <Bell size={16} className="text-gold" />
              أحدث التنبيهات
            </h3>
            <button onClick={() => setActiveTab('notifications')} className="text-xs text-gold font-bold hover:underline">
              عرض الكل ({notifications.length})
            </button>
          </div>
          <div className="space-y-2.5">
            {notifications.slice(0, 4).map(n => (
              <div key={n.id} role="button" onClick={() => openAdminNotification(n)} className="cursor-pointer flex items-start gap-2.5 p-2.5 rounded-xl bg-gray-50 dark:bg-white/5 border border-gray-100 dark:border-white/10 text-xs">
                <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                  n.event === 'documents_submitted' ? 'bg-blue-100 text-blue-600' : 
                  (n.event === 'contract_signed' || n.event === 'note_signed') ? 'bg-emerald-100 text-emerald-600' : 'bg-gold/10 text-gold'
                }`}>
                  {n.event === 'documents_submitted' ? <RefreshCw size={13} /> : 
                   (n.event === 'contract_signed' || n.event === 'note_signed') ? <PenTool size={13} /> : <Bell size={13} />}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-1 mb-0.5">
                    <span className="font-bold text-brand dark:text-gold truncate">{n.user_name || 'تنبيه نظام'}</span>
                    <span className="text-[10px] text-muted shrink-0">{new Date(n.created_at).toLocaleDateString('ar-SA')}</span>
                  </div>
                  <p className="text-[11px] text-muted truncate">{n.message}</p>
                </div>
              </div>
            ))}
            {notifications.length === 0 && (
              <div className="py-6 text-center text-xs text-muted">لا توجد تنبيهات حالياً</div>
            )}
          </div>
        </Card>

        <Card className="p-3.5 sm:p-5">
          <div className="flex items-center justify-between mb-4 pb-2 border-b border-gold/10">
            <h3 className="font-bold text-sm text-brand dark:text-white flex items-center gap-2">
              <Clock size={16} className="text-gold" />
              أحدث الطلبات الواردة
            </h3>
            <button onClick={() => setActiveTab('all_requests')} className="text-xs text-gold font-bold hover:underline">
              عرض كافة الطلبات ({submissions.length})
            </button>
          </div>
          <div className="space-y-2.5">
            {submissions.slice(0, 4).map(s => (
              <div 
                key={s.id} 
                onClick={() => setSelectedSubmission(s)}
                className="flex items-center justify-between p-2.5 rounded-xl bg-gray-50 dark:bg-white/5 border border-gray-100 dark:border-white/10 text-xs cursor-pointer hover:border-gold/30 transition-all"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-7 h-7 rounded-lg bg-brand text-gold flex items-center justify-center font-bold text-xs shrink-0">
                    {(s.user_name || '؟')[0]}
                  </div>
                  <div className="min-w-0">
                    <div className="font-bold text-brand dark:text-white truncate">{s.user_name || 'عميل'}</div>
                    <div className="text-[10px] text-muted truncate">{s.type === 'waive_request' ? 'طلب إعفاء' : s.type === 'service_request' ? 'طلب خدمة' : 'طلب جدولة'}</div>
                  </div>
                </div>
                <span className={`text-[9px] font-bold px-2 py-0.5 rounded-full border shrink-0 ${getStatusColor(s.status)}`}>
                  {getStatusLabel(s.status)}
                </span>
              </div>
            ))}
            {submissions.length === 0 && (
              <div className="py-6 text-center text-xs text-muted">لا توجد طلبات واردة حتى الآن</div>
            )}
          </div>
        </Card>
      </div>
    </div>
  );

  const renderStats = () => (
    <div className="space-y-4 sm:space-y-6 md:space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div className="grid grid-cols-2 md:grid-cols-5 gap-2 sm:gap-3 md:gap-4">
        <StatCard icon={<Users className="text-indigo-600" />} label="إجمالي العملاء" value={stats.totalUsers} color="indigo" />
        <StatCard icon={<FileText className="text-brand" />} label="إجمالي الطلبات" value={stats.totalRequests} color="brand" />
        <StatCard icon={<Clock className="text-blue-500" />} label="طلبات جديدة" value={stats.newRequests} color="blue" />
        <StatCard icon={<RefreshCw className="text-indigo-500" />} label="تحت الإجراء" value={stats.processing} color="indigo" />
        <StatCard icon={<TrendingUp className="text-amber-500" />} label="قيد التنفيذ" value={stats.executing} color="amber" />
        <StatCard icon={<CheckCircle className="text-emerald-500" />} label="مكتملة" value={stats.completed} color="emerald" />
        <StatCard icon={<AlertCircle className="text-rose-500" />} label="مرفوضة" value={stats.rejected} color="rose" />
        <StatCard icon={<PenTool className="text-brand" />} label="العقود المرسلة" value={stats.contractsSent} color="brand" />
        <StatCard icon={<FileClock className="text-amber-600" />} label="بانتظار التوقيع" value={stats.pendingSignature} color="amber" />
        <StatCard icon={<FileCheck className="text-emerald-600" />} label="عقود موقعة" value={stats.signedContracts} color="emerald" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="p-3 sm:p-4 md:p-6">
          <div className="flex items-center justify-between mb-6">
            <h3 className="font-bold text-brand flex items-center gap-2">
              <Bell size={18} className="text-gold" />
              أحدث التنبيهات
            </h3>
            <button onClick={() => setActiveTab('notifications')} className="text-xs text-gold hover:underline">عرض الكل</button>
          </div>
          <div className="space-y-4">
            {notifications.slice(0, 5).map(n => (
              <div key={n.id} role="button" onClick={() => openAdminNotification(n)} className="cursor-pointer flex items-start gap-3 p-3 rounded-xl bg-gray-50 dark:bg-white/5 border border-gray-100 dark:border-white/10">
                <div className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${
                  n.event === 'documents_submitted' ? 'bg-blue-100 text-blue-600' : 
                  (n.event === 'contract_signed' || n.event === 'note_signed') ? 'bg-emerald-100 text-emerald-600' : 'bg-gold/10 text-gold'
                }`}>
                  {n.event === 'documents_submitted' ? <RefreshCw size={14} /> : 
                   (n.event === 'contract_signed' || n.event === 'note_signed') ? <PenTool size={14} /> : <Bell size={14} />}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[10px] font-bold text-brand dark:text-gold">{n.user_name}</span>
                    <span className="text-[9px] text-muted">{new Date(n.created_at).toLocaleString('ar-SA')}</span>
                  </div>
                  <p className="text-xs text-muted truncate">{n.message}</p>
                </div>
              </div>
            ))}
          </div>
        </Card>

        <Card className="p-3 sm:p-4 md:p-6">
          <div className="flex items-center justify-between mb-6">
            <h3 className="font-bold text-brand flex items-center gap-2">
              <TrendingUp size={18} className="text-gold" />
              الطلبات الأخيرة
            </h3>
            <button onClick={() => setActiveTab('waive_requests')} className="text-xs text-gold hover:underline">عرض الكل</button>
          </div>
          <div className="space-y-4">
            {submissions.slice(0, 5).map(s => (
              <div key={s.id} className="flex items-center justify-between p-3 rounded-xl bg-gray-50 dark:bg-white/5 border border-gray-100 dark:border-white/10">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-full bg-brand text-gold flex items-center justify-center font-bold text-xs">
                    {(s.user_name || '؟')[0]}
                  </div>
                  <div>
                    <div className="text-xs font-bold text-brand dark:text-white">{s.user_name}</div>
                    <div className="text-[10px] text-muted">{s.type === 'waive_request' ? 'طلب إعفاء' : 'إعادة جدولة'}</div>
                  </div>
                </div>
                <span className={`text-[9px] font-bold px-2 py-1 rounded-full border ${getStatusColor(s.status)}`}>
                  {getStatusLabel(s.status)}
                </span>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );

  const renderClients = () => (
    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <Card className="overflow-hidden">
      <div className="p-4 border-b border-gold/10 flex flex-col md:flex-row gap-4 items-center justify-between bg-gray-50/50 dark:bg-white/5">
        <div className="relative w-full md:w-96">
          <Search className="absolute right-3 top-1/2 -translate-y-1/2 text-muted" size={18} />
          <input 
            type="text" 
            placeholder="بحث باسم العميل أو رقم الملف..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pr-9 pl-3 py-2 bg-white dark:bg-[#06010a] border border-gold/20 rounded-xl text-xs sm:text-sm focus:border-gold outline-none shadow-sm"
          />
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" className="gap-2">
            <Filter size={14} />
            تصفية
          </Button>
          <Button variant="outline" className="gap-2">
            <Download size={14} />
            تصدير
          </Button>
        </div>
      </div>
      {/* Simple list — client name + phone + open arrow */}
      <div className="divide-y divide-gold/5">
        {filteredUsers.map((u) => (
          <button key={u.id} onClick={() => setSelectedUser(u)}
            className="w-full flex items-center gap-3 p-4 hover:bg-gold/5 transition-colors text-right group">
            <div className="w-10 h-10 rounded-full bg-brand text-gold flex items-center justify-center font-bold text-sm shrink-0">{(u.name || '؟')[0]}</div>
            <div className="min-w-0 flex-1">
              <div className="text-sm font-bold text-brand dark:text-white truncate group-hover:text-gold transition-colors">{u.name || '---'}</div>
              <div className="flex items-center gap-3 mt-0.5 text-xs text-muted">
                <span className="font-mono" dir="ltr">{u.phone || u.mobile || '---'}</span>
                {(u.file_number || u.fileNumber) && (
                  <span className="text-gold font-mono bg-gold/10 px-1.5 py-0.5 rounded text-[10px] font-bold">
                    {u.file_number || u.fileNumber}
                  </span>
                )}
              </div>
            </div>
            <ChevronLeft size={18} className="text-muted group-hover:text-gold shrink-0" />
          </button>
        ))}
        {filteredUsers.length === 0 && (
          <div className="p-8 text-center text-muted text-sm">لا يوجد عملاء مسجلين</div>
        )}
      </div>

    </Card>
    </div>
  );

  const renderRequests = (types: string | string[]) => {
    const isAll = types === 'all';
    const typeArray = Array.isArray(types) ? types : (isAll ? [] : [types]);
    const requests = isAll ? filteredSubmissions : filteredSubmissions.filter(s => typeArray.includes(s.type));
    const isWaiveOrReschedule = !isAll && typeArray.some(t => ['waive_request', 'rescheduling_request', 'scheduling_request'].includes(t));
    return (
      <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
        {isWaiveOrReschedule && (
          <div className="bg-gradient-to-r from-brand via-[#1e0728] to-[#2e0b3c] p-4 rounded-2xl border border-gold/30 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-lg">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-gold/20 text-gold flex items-center justify-center font-bold shrink-0 border border-gold/30">
                <FileSpreadsheet size={20} />
              </div>
              <div>
                <div className="text-xs sm:text-sm font-black text-white">المنظومة المركزية لمعالجة وجدولة طلبات الإعفاء والجدولة</div>
                <div className="text-[11px] text-gray-300">عرض تفاعلي شامل يتضمن فرز البنوك والمنتجات والجدولة وتحديث الحالات.</div>
              </div>
            </div>
            <button
              onClick={() => setActiveTab('waive_rescheduling_management')}
              className="px-4 py-2 rounded-xl bg-gold text-brand hover:bg-gold-light font-black text-xs transition-all flex items-center gap-1.5 shrink-0 self-start sm:self-auto shadow-sm"
            >
              <span>فتح منظومة المعالجة والجدولة</span>
              <ChevronLeft size={14} />
            </button>
          </div>
        )}
        <Card className="overflow-hidden">
        <div className="p-4 border-b border-gold/10 flex flex-col md:flex-row gap-4 items-center justify-between bg-gray-50/50 dark:bg-white/5">
          <div className="relative w-full md:w-96">
            <Search className="absolute right-3 top-1/2 -translate-y-1/2 text-muted" size={18} />
            <input 
              type="text" 
              placeholder="بحث بالاسم أو رقم الطلب..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pr-9 pl-3 py-2 bg-white dark:bg-[#06010a] border border-gold/20 rounded-xl text-xs sm:text-sm focus:border-gold outline-none shadow-sm"
            />
          </div>
          <div className="flex items-center gap-3">
            <select 
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="bg-white dark:bg-[#06010a] border border-gold/20 rounded-xl px-3 py-2 text-xs sm:text-sm outline-none focus:border-gold shadow-sm"
            >
              <option value="all">كل الحالات</option>
              <option value="pending">جديد</option>
              <option value="processing">تحت الإجراء</option>
              <option value="executing">قيد التنفيذ</option>
              <option value="completed">مكتمل</option>
              <option value="rejected">مرفوض</option>
            </select>
          </div>
        </div>
        {/* Desktop Table */}
        <div className="hidden md:block overflow-x-auto custom-scrollbar">
          <table className="w-full text-right border-collapse">
            <thead>
              <tr className="text-xs font-bold text-muted bg-gray-50 dark:bg-black/20 border-b border-gold/10">
                <th className="p-4 whitespace-nowrap">العميل</th>
                <th className="p-4 whitespace-nowrap">رقم الملف</th>
                {isAll && <th className="p-4 whitespace-nowrap">نوع الطلب</th>}
                <th className="p-4 whitespace-nowrap">الجهة التمويلية</th>
                <th className="p-4 whitespace-nowrap">مبلغ المديونية</th>
                <th className="p-4 whitespace-nowrap">تاريخ الطلب</th>
                <th className="p-4 whitespace-nowrap">الحالة</th>
                <th className="p-4 whitespace-nowrap">الإجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gold/5">
              {requests.map(s => (
                <tr key={s.id} className="hover:bg-gold/5 transition-colors group">
                  <td className="p-4 whitespace-nowrap">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-full bg-brand text-gold flex items-center justify-center font-bold text-xs">{(s.user_name || '؟')[0]}</div>
                      <div className="text-sm font-bold text-brand dark:text-white group-hover:text-gold transition-colors">{s.user_name}</div>
                    </div>
                  </td>
                  <td className="p-4 text-xs font-mono text-muted whitespace-nowrap">{s.id}</td>
                  {isAll && (
                    <td className="p-4 whitespace-nowrap">
                      <span className="text-[11px] font-bold text-gold px-2.5 py-1 rounded-full bg-gold/10 border border-gold/20">
                        {s.type === 'waive_request' ? 'طلب إعفاء' :
                         s.type === 'rescheduling_request' || s.type === 'scheduling_request' ? 'طلب جدولة' :
                         s.type === 'service_request' ? 'طلب خدمة' : 'طلب عام'}
                      </span>
                    </td>
                  )}
                  <td className="p-4 text-xs text-brand dark:text-gray-300 whitespace-nowrap">{s.data?.bank || '---'}</td>
                  <td className="p-4 text-xs font-bold text-brand dark:text-white whitespace-nowrap">{s.data?.totalAmount ? `${formatAmount(s.data.totalAmount)} ر.س` : '---'}</td>
                  <td className="p-4 text-xs text-muted whitespace-nowrap">{new Date(s.created_at || s.timestamp).toLocaleDateString('ar-SA')}</td>
                  <td className="p-4">
                    <select 
                      value={s.status}
                      onChange={(e) => updateStatus(s.id, e.target.value)}
                      className={`text-[10px] font-bold px-3 py-1.5 rounded-full border outline-none shadow-sm transition-all ${getStatusColor(s.status)}`}
                    >
                      <option value="pending">جديد</option>
                      <option value="processing">تحت الإجراء</option>
                      <option value="executing">قيد التنفيذ</option>
                      <option value="completed">مكتمل</option>
                      <option value="rejected">مرفوض</option>
                    </select>
                  </td>
                  <td className="p-4">
                    <button onClick={() => { setSelectedSubmission(s); fetchSubmissionHistory(s.id); }} className="p-2 hover:bg-gold/10 text-gold rounded-lg transition-colors"><Eye size={16} /></button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {/* Mobile Cards */}
        <div className="md:hidden divide-y divide-gold/5">
          {requests.map(s => (
            <div key={s.id} className="p-3 space-y-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-full bg-brand text-gold flex items-center justify-center font-bold text-[10px]">{(s.user_name || '؟')[0]}</div>
                  <div className="text-xs font-bold text-brand dark:text-white">{s.user_name}</div>
                </div>
                <div className="flex items-center gap-1">
                  <select 
                    value={s.status}
                    onChange={(e) => updateStatus(s.id, e.target.value)}
                    className={`text-[9px] font-bold px-2 py-1 rounded-full border outline-none ${getStatusColor(s.status)}`}
                  >
                    <option value="pending">جديد</option>
                    <option value="processing">تحت الإجراء</option>
                    <option value="executing">قيد التنفيذ</option>
                    <option value="completed">مكتمل</option>
                    <option value="rejected">مرفوض</option>
                  </select>
                  <button onClick={() => { setSelectedSubmission(s); fetchSubmissionHistory(s.id); }} className="p-1.5 hover:bg-gold/10 text-gold rounded-lg"><Eye size={14} /></button>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-[10px] pr-9">
                <div><span className="text-muted">رقم الملف:</span> <span className="font-mono text-muted">{s.id}</span></div>
                {isAll && (
                  <div>
                    <span className="text-muted">النوع: </span>
                    <span className="font-bold text-gold">
                      {s.type === 'waive_request' ? 'طلب إعفاء' :
                       s.type === 'rescheduling_request' || s.type === 'scheduling_request' ? 'طلب جدولة' :
                       s.type === 'service_request' ? 'طلب خدمة' : 'طلب عام'}
                    </span>
                  </div>
                )}
                <div><span className="text-muted">الجهة:</span> <span className="text-brand dark:text-gray-300">{s.data?.bank || '---'}</span></div>
                <div><span className="text-muted">المبلغ:</span> <span className="font-bold text-brand dark:text-white">{s.data?.totalAmount ? `${formatAmount(s.data.totalAmount)} ر.س` : '---'}</span></div>
                <div><span className="text-muted">التاريخ:</span> <span className="text-muted">{new Date(s.created_at || s.timestamp).toLocaleDateString('ar-SA')}</span></div>
              </div>
            </div>
          ))}
        </div>
      </Card>
      </div>
    );
  };

  const filteredInvoices = useMemo(() => {
    return adminInvoices.filter(inv => {
      const search = searchTerm.toLowerCase();
      return (inv.user_name || '').toLowerCase().includes(search) || 
             (inv.id || '').toLowerCase().includes(search) ||
             (inv.submission_id || '').toLowerCase().includes(search);
    });
  }, [adminInvoices, searchTerm]);

  const renderInvoices = () => (
    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <Card className="overflow-hidden">
      <div className="p-4 border-b border-gold/10 flex flex-col md:flex-row gap-4 items-center justify-between bg-gray-50/50 dark:bg-white/5">
        <div className="relative w-full md:w-96">
          <Search className="absolute right-3 top-1/2 -translate-y-1/2 text-muted" size={18} />
          <input 
            type="text" 
            placeholder="بحث باسم العميل أو رقم الفاتورة..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pr-9 pl-3 py-2 bg-white dark:bg-[#06010a] border border-gold/20 rounded-xl text-xs sm:text-sm focus:border-gold outline-none shadow-sm"
          />
        </div>
      </div>
      {/* Desktop Table */}
      <div className="hidden md:block overflow-x-auto custom-scrollbar">
        <table className="w-full text-right border-collapse">
          <thead>
            <tr className="text-xs font-bold text-muted bg-gray-50 dark:bg-black/20 border-b border-gold/10">
              <th className="p-4 whitespace-nowrap">العميل</th>
              <th className="p-4 whitespace-nowrap">رقم الفاتورة</th>
              <th className="p-4 whitespace-nowrap">نوع الخدمة</th>
              <th className="p-4 whitespace-nowrap">المبلغ</th>
              <th className="p-4 whitespace-nowrap">تاريخ الإصدار</th>
              <th className="p-4 whitespace-nowrap">حالة السداد</th>
              <th className="p-4 whitespace-nowrap">تاريخ السداد</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gold/5">
            {filteredInvoices.map(inv => (
              <tr key={inv.id} className="hover:bg-gold/5 transition-colors group">
                <td className="p-4 whitespace-nowrap">
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-full bg-brand text-gold flex items-center justify-center font-bold text-xs">{(inv.user_name || '؟')[0]}</div>
                    <div className="text-sm font-bold text-brand dark:text-white group-hover:text-gold transition-colors">{inv.user_name || '---'}</div>
                  </div>
                </td>
                <td className="p-4 text-xs font-mono text-muted whitespace-nowrap">{inv.id}</td>
                <td className="p-4 text-xs text-brand dark:text-gray-300 whitespace-nowrap">{inv.type === 'rescheduling_request' ? 'إعادة جدولة' : inv.type === 'seized_amounts_request' ? 'مبالغ محجوزة' : 'إعفاء'}</td>
                <td className="p-4 text-xs font-bold text-brand dark:text-white whitespace-nowrap">{formatAmount(inv.amount)} ر.س</td>
                <td className="p-4 text-xs text-muted whitespace-nowrap">{new Date(inv.created_at).toLocaleDateString('ar-SA')}</td>
                <td className="p-4">
                  <span className={`text-[10px] font-bold px-3 py-1 rounded-full border whitespace-nowrap ${inv.status === 'paid' ? 'bg-emerald-50 text-emerald-600 border-emerald-100' : 'bg-amber-50 text-amber-600 border-amber-100'}`}>
                    {inv.status === 'paid' ? 'مسددة' : 'بانتظار السداد'}
                  </span>
                </td>
                <td className="p-4 text-xs text-muted whitespace-nowrap">{inv.paid_at ? new Date(inv.paid_at).toLocaleDateString('ar-SA') : '---'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {/* Mobile Cards */}
      <div className="md:hidden divide-y divide-gold/5">
        {filteredInvoices.map(inv => (
          <div key={inv.id} className="p-3 space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-full bg-brand text-gold flex items-center justify-center font-bold text-[10px]">{(inv.user_name || '؟')[0]}</div>
                <div className="text-xs font-bold text-brand dark:text-white">{inv.user_name || '---'}</div>
              </div>
              <span className={`text-[9px] font-bold px-2 py-0.5 rounded-full border ${inv.status === 'paid' ? 'bg-emerald-50 text-emerald-600 border-emerald-100' : 'bg-amber-50 text-amber-600 border-amber-100'}`}>
                {inv.status === 'paid' ? 'مسددة' : 'بانتظار السداد'}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-[10px] pr-9">
              <div><span className="text-muted">رقم الفاتورة:</span> <span className="font-mono text-muted">{inv.id}</span></div>
              <div><span className="text-muted">نوع الخدمة:</span> <span className="text-brand dark:text-gray-300">{inv.type === 'rescheduling_request' ? 'إعادة جدولة' : 'إعفاء'}</span></div>
              <div><span className="text-muted">المبلغ:</span> <span className="font-bold text-brand dark:text-white">{formatAmount(inv.amount)} ر.س</span></div>
              <div><span className="text-muted">التاريخ:</span> <span className="text-muted">{new Date(inv.created_at).toLocaleDateString('ar-SA')}</span></div>
            </div>
          </div>
        ))}
      </div>
    </Card>
    </div>
  );

  const filteredPromissoryNotes = useMemo(() => {
    const search = searchTerm.toLowerCase();
    if (!search) return promissoryNotes;
    return promissoryNotes.filter((n: any) =>
      (n.user_name || '').toLowerCase().includes(search) ||
      (n.id || '').toLowerCase().includes(search) ||
      (n.submission_id || '').toLowerCase().includes(search)
    );
  }, [promissoryNotes, searchTerm]);

  const renderPromissoryNotes = () => (
    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <Card className="overflow-hidden">
        <div className="p-4 border-b border-gold/10 flex flex-col md:flex-row gap-4 items-center justify-between bg-gray-50/50 dark:bg-white/5">
          <div className="relative w-full md:w-96">
            <Search className="absolute right-3 top-1/2 -translate-y-1/2 text-muted" size={18} />
            <input type="text" placeholder="بحث باسم العميل أو رقم السند..." value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pr-9 pl-3 py-2 bg-white dark:bg-[#06010a] border border-gold/20 rounded-xl text-xs sm:text-sm focus:border-gold outline-none shadow-sm" />
          </div>
        </div>
        <div className="hidden md:block overflow-x-auto custom-scrollbar">
          <table className="w-full text-right border-collapse">
            <thead>
              <tr className="text-xs font-bold text-muted bg-gray-50 dark:bg-black/20 border-b border-gold/10">
                <th className="p-4">العميل</th>
                <th className="p-4">رقم السند</th>
                <th className="p-4">رقم الطلب</th>
                <th className="p-4">المبلغ</th>
                <th className="p-4">تاريخ الإصدار</th>
                <th className="p-4">حالة التوقيع</th>
                <th className="p-4">إجراء</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gold/5">
              {filteredPromissoryNotes.map((n: any) => (
                <tr key={n.id} className="hover:bg-gold/5 transition-colors group">
                  <td className="p-4">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-full bg-brand text-gold flex items-center justify-center font-bold text-xs">{(n.user_name || '؟')[0]}</div>
                      <div className="text-sm font-bold text-brand dark:text-white">{n.user_name || '---'}</div>
                    </div>
                  </td>
                  <td className="p-4 text-xs font-mono text-muted">{n.id}</td>
                  <td className="p-4 text-xs font-mono text-muted">{n.submission_id}</td>
                  <td className="p-4 text-xs font-bold text-brand dark:text-white">{formatAmount(Number(n.amount) || 0)} ر.س</td>
                  <td className="p-4 text-xs text-muted">{new Date(n.created_at).toLocaleDateString('ar-SA')}</td>
                  <td className="p-4">
                    <span className={`text-[10px] font-bold px-3 py-1 rounded-full border ${n.signed_at ? 'bg-emerald-50 text-emerald-600 border-emerald-100' : 'bg-amber-50 text-amber-600 border-amber-100'}`}>
                      {n.signed_at ? 'موقع' : 'بانتظار التوقيع'}
                    </span>
                  </td>
                  <td className="p-4">
                    <button onClick={() => window.open(`#/promissory/${n.id}`, '_blank')} className="px-3 py-1.5 rounded-lg bg-brand text-gold text-[10px] font-bold hover:bg-brand/90">
                      عرض السند
                    </button>
                  </td>
                </tr>
              ))}
              {filteredPromissoryNotes.length === 0 && (
                <tr><td colSpan={7} className="p-8 text-center text-xs text-muted">لا توجد سندات أمر حالياً</td></tr>
              )}
            </tbody>
          </table>
        </div>
        {/* Mobile cards */}
        <div className="md:hidden divide-y divide-gold/5">
          {filteredPromissoryNotes.map((n: any) => (
            <div key={n.id} className="p-3 space-y-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-full bg-brand text-gold flex items-center justify-center font-bold text-[10px]">{(n.user_name || '؟')[0]}</div>
                  <div className="text-xs font-bold text-brand dark:text-white">{n.user_name || '---'}</div>
                </div>
                <span className={`text-[9px] font-bold px-2 py-0.5 rounded-full border ${n.signed_at ? 'bg-emerald-50 text-emerald-600 border-emerald-100' : 'bg-amber-50 text-amber-600 border-amber-100'}`}>
                  {n.signed_at ? 'موقع' : 'بانتظار التوقيع'}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-[10px] pr-9">
                <div><span className="text-muted">رقم السند:</span> <span className="font-mono text-muted">{n.id}</span></div>
                <div><span className="text-muted">المبلغ:</span> <span className="font-bold text-brand dark:text-white">{formatAmount(Number(n.amount) || 0)} ر.س</span></div>
              </div>
              <button onClick={() => window.open(`#/promissory/${n.id}`, '_blank')} className="w-full mt-1 px-3 py-1.5 rounded-lg bg-brand text-gold text-[10px] font-bold">
                عرض السند
              </button>
            </div>
          ))}
          {filteredPromissoryNotes.length === 0 && (
            <div className="p-8 text-center text-xs text-muted">لا توجد سندات أمر حالياً</div>
          )}
        </div>
      </Card>
    </div>
  );

  const renderContracts = () => (
    <div className="space-y-4 sm:space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
      {/* Sub Tabs: عقود العملاء | عقود الموظفين */}
      <div className="flex items-center gap-2 p-1 bg-gray-200/60 dark:bg-white/5 rounded-2xl w-fit">
        <button
          onClick={() => setContractsSubTab('clients')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all ${contractsSubTab === 'clients' ? 'bg-brand text-gold shadow-md' : 'text-muted hover:text-brand dark:hover:text-gold'}`}
        >
          <Users size={16} />
          <span>عقود العملاء</span>
          <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-white/20">{filteredContracts.length}</span>
        </button>
        <button
          onClick={() => setContractsSubTab('employees')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all ${contractsSubTab === 'employees' ? 'bg-brand text-gold shadow-md' : 'text-muted hover:text-brand dark:hover:text-gold'}`}
        >
          <UserCheck size={16} />
          <span>عقود الموظفين</span>
          <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-white/20">{employeeContracts.length}</span>
        </button>
      </div>

      {contractsSubTab === 'clients' ? (
        <Card className="overflow-hidden">
        <div className="p-4 border-b border-gold/10 flex flex-col md:flex-row gap-4 items-center justify-between bg-gray-50/50 dark:bg-white/5">
          <div className="relative w-full md:w-96">
            <Search className="absolute right-3 top-1/2 -translate-y-1/2 text-muted" size={18} />
            <input 
              type="text" 
              placeholder="بحث باسم العميل أو رقم الملف..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pr-9 pl-3 py-2 bg-white dark:bg-[#06010a] border border-gold/20 rounded-xl text-xs sm:text-sm focus:border-gold outline-none shadow-sm"
            />
          </div>
        </div>
        {/* Desktop Table */}
        <div className="hidden md:block overflow-x-auto custom-scrollbar">
          <table className="w-full text-right border-collapse">
            <thead>
              <tr className="text-xs font-bold text-muted bg-gray-50 dark:bg-black/20 border-b border-gold/10">
                <th className="p-4 whitespace-nowrap">العميل</th>
                <th className="p-4 whitespace-nowrap">رقم الملف</th>
                <th className="p-4 whitespace-nowrap">نوع العقد</th>
                <th className="p-4 whitespace-nowrap">تاريخ الإرسال</th>
                <th className="p-4 whitespace-nowrap">حالة العقد</th>
                <th className="p-4 whitespace-nowrap">تاريخ التوقيع</th>
                <th className="p-4 whitespace-nowrap">الإجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gold/5">
              {filteredContracts.map(c => (
                <tr key={c.id} className="hover:bg-gold/5 transition-colors group">
                  <td className="p-4 whitespace-nowrap">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-full bg-brand text-gold flex items-center justify-center font-bold text-xs">{(c.user_name || '؟')[0]}</div>
                      <div className="text-sm font-bold text-brand dark:text-white group-hover:text-gold transition-colors">{c.user_name}</div>
                    </div>
                  </td>
                  <td className="p-4 text-xs font-mono text-muted whitespace-nowrap">{c.file_number}</td>
                  <td className="p-4 text-xs text-brand dark:text-gray-300 whitespace-nowrap">{c.type === 'waive_request' ? 'عقد إعفاء' : 'عقد جدولة'}</td>
                  <td className="p-4 text-xs text-muted whitespace-nowrap">{new Date(c.created_at).toLocaleDateString('ar-SA')}</td>
                  <td className="p-4">
                    <span className={`text-[10px] font-bold px-3 py-1 rounded-full border whitespace-nowrap ${c.signed_at ? 'bg-emerald-50 text-emerald-600 border-emerald-100' : 'bg-amber-50 text-amber-600 border-amber-100'}`}>
                      {c.signed_at ? 'تم التوقيع' : 'في انتظار التوقيع'}
                    </span>
                  </td>
                  <td className="p-4 text-xs text-muted whitespace-nowrap">{c.signed_at ? new Date(c.signed_at).toLocaleString('ar-SA') : '---'}</td>
                  <td className="p-4">
                    <div className="flex items-center gap-2">
                      <button onClick={() => setSelectedContract(c)} className="p-2 hover:bg-gold/10 text-gold rounded-lg transition-colors" title="عرض العقد"><Eye size={16} /></button>
                      <button onClick={() => { setSelectedContract(c); setAutoPrint(true); }} className="p-2 hover:bg-gold/10 text-gold rounded-lg transition-colors" title="طباعة العقد"><Printer size={16} /></button>
                      <button onClick={() => { setSelectedContract(c); }} className="p-2 hover:bg-gold/10 text-gold rounded-lg transition-colors" title="تحميل العقد"><Download size={16} /></button>
                      {!c.signed_at && (
                        <button onClick={() => sendContract(c.user_id, c.submission_id)} className="p-2 hover:bg-gold/10 text-gold rounded-lg transition-colors" title="إعادة إرسال"><RefreshCw size={16} /></button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {/* Mobile Cards */}
        <div className="md:hidden divide-y divide-gold/5">
          {filteredContracts.map(c => (
            <div key={c.id} className="p-3 space-y-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-full bg-brand text-gold flex items-center justify-center font-bold text-[10px]">{(c.user_name || '؟')[0]}</div>
                  <div className="text-xs font-bold text-brand dark:text-white">{c.user_name}</div>
                </div>
                <span className={`text-[9px] font-bold px-2 py-0.5 rounded-full border ${c.signed_at ? 'bg-emerald-50 text-emerald-600 border-emerald-100' : 'bg-amber-50 text-amber-600 border-amber-100'}`}>
                  {c.signed_at ? 'تم التوقيع' : 'في انتظار التوقيع'}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-[10px] pr-9">
                <div><span className="text-muted">رقم الملف:</span> <span className="font-mono text-muted">{c.file_number}</span></div>
                <div><span className="text-muted">نوع العقد:</span> <span className="text-brand dark:text-gray-300">{c.type === 'waive_request' ? 'عقد إعفاء' : 'عقد جدولة'}</span></div>
                <div><span className="text-muted">تاريخ الإرسال:</span> <span className="text-muted">{new Date(c.created_at).toLocaleDateString('ar-SA')}</span></div>
                <div><span className="text-muted">تاريخ التوقيع:</span> <span className="text-muted">{c.signed_at ? new Date(c.signed_at).toLocaleString('ar-SA') : '---'}</span></div>
              </div>
              <div className="flex items-center gap-1 pr-9">
                <button onClick={() => setSelectedContract(c)} className="p-1.5 hover:bg-gold/10 text-gold rounded-lg" title="عرض العقد"><Eye size={14} /></button>
                <button onClick={() => { setSelectedContract(c); }} className="p-1.5 hover:bg-gold/10 text-gold rounded-lg" title="تحميل العقد"><Download size={14} /></button>
                <button onClick={() => { setSelectedContract(c); setAutoPrint(true); }} className="p-1.5 hover:bg-gold/10 text-gold rounded-lg" title="طباعة العقد"><Printer size={14} /></button>
                {!c.signed_at && (
                  <button onClick={() => sendContract(c.user_id, c.submission_id)} className="p-1.5 hover:bg-gold/10 text-gold rounded-lg" title="إعادة إرسال"><RefreshCw size={14} /></button>
                )}
              </div>
            </div>
          ))}
        </div>
      </Card>
      ) : (
        <Card className="overflow-hidden">
          <div className="p-4 border-b border-gold/10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 bg-gray-50/50 dark:bg-white/5">
            <div>
              <h4 className="text-sm font-bold text-brand dark:text-white">عقود العمل والتوظيف المعتمدة</h4>
              <p className="text-[11px] text-muted">إدارة عقود موظفي واستشاريي ريفانس المالية الموثقة رسمياً</p>
            </div>
            <div className="px-3 py-1.5 rounded-xl bg-gold/10 text-gold border border-gold/20 text-xs font-bold flex items-center gap-1.5">
              <ShieldCheck size={14} />
              <span>موثقة عبر منصة قوى والأنظمة الرسمية</span>
            </div>
          </div>
          {/* Employee Contracts Desktop Table */}
          <div className="hidden md:block overflow-x-auto custom-scrollbar">
            <table className="w-full text-right border-collapse">
              <thead>
                <tr className="text-xs font-bold text-muted bg-gray-50 dark:bg-black/20 border-b border-gold/10">
                  <th className="p-4 whitespace-nowrap">الموظف</th>
                  <th className="p-4 whitespace-nowrap">الرقم الوظيفي</th>
                  <th className="p-4 whitespace-nowrap">المسمى الوظيفي</th>
                  <th className="p-4 whitespace-nowrap">نوع العقد</th>
                  <th className="p-4 whitespace-nowrap">تاريخ البدء</th>
                  <th className="p-4 whitespace-nowrap">تاريخ الانتهاء</th>
                  <th className="p-4 whitespace-nowrap">الراتب الأساسي</th>
                  <th className="p-4 whitespace-nowrap">حالة العقد</th>
                  <th className="p-4 whitespace-nowrap">الإجراءات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gold/5">
                {employeeContracts.map(ec => (
                  <tr key={ec.id} className="hover:bg-gold/5 transition-colors group">
                    <td className="p-4 whitespace-nowrap">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-brand text-gold flex items-center justify-center font-bold text-xs">{(ec.employeeName || '؟')[0]}</div>
                        <div className="text-sm font-bold text-brand dark:text-white group-hover:text-gold transition-colors">{ec.employeeName}</div>
                      </div>
                    </td>
                    <td className="p-4 text-xs font-mono text-muted whitespace-nowrap">{ec.employeeId}</td>
                    <td className="p-4 text-xs text-brand dark:text-gray-300 font-bold whitespace-nowrap">{ec.role}</td>
                    <td className="p-4 text-xs text-muted whitespace-nowrap">{ec.contractType}</td>
                    <td className="p-4 text-xs text-muted whitespace-nowrap">{ec.startDate}</td>
                    <td className="p-4 text-xs text-muted whitespace-nowrap">{ec.endDate}</td>
                    <td className="p-4 text-xs font-bold text-brand dark:text-white whitespace-nowrap">{ec.salary}</td>
                    <td className="p-4">
                      <span className="text-[10px] font-bold px-3 py-1 rounded-full border bg-emerald-50 text-emerald-600 border-emerald-100 whitespace-nowrap">
                        {ec.status}
                      </span>
                    </td>
                    <td className="p-4">
                      <div className="flex items-center gap-2">
                        <button onClick={() => window.print()} className="p-2 hover:bg-gold/10 text-gold rounded-lg transition-colors" title="طباعة العقد"><Printer size={16} /></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {/* Employee Contracts Mobile Cards */}
          <div className="md:hidden divide-y divide-gold/5">
            {employeeContracts.map(ec => (
              <div key={ec.id} className="p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="w-7 h-7 rounded-full bg-brand text-gold flex items-center justify-center font-bold text-[10px]">{(ec.employeeName || '؟')[0]}</div>
                    <div>
                      <div className="text-xs font-bold text-brand dark:text-white">{ec.employeeName}</div>
                      <div className="text-[10px] text-muted">{ec.role}</div>
                    </div>
                  </div>
                  <span className="text-[9px] font-bold px-2 py-0.5 rounded-full border bg-emerald-50 text-emerald-600 border-emerald-100">
                    {ec.status}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-[10px] pr-9">
                  <div><span className="text-muted">الرقم الوظيفي:</span> <span className="font-mono text-muted">{ec.employeeId}</span></div>
                  <div><span className="text-muted">الراتب:</span> <span className="font-bold text-brand dark:text-gold">{ec.salary}</span></div>
                  <div><span className="text-muted">من:</span> <span className="text-muted">{ec.startDate}</span></div>
                  <div><span className="text-muted">إلى:</span> <span className="text-muted">{ec.endDate}</span></div>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );

  const renderNotifications = () => (
    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <Card className="p-3 sm:p-6">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between mb-4 sm:mb-8 gap-3">
        <h3 className="font-bold text-brand text-sm sm:text-lg flex items-center gap-2">
          <Bell size={20} className="text-gold" />
          سجل التنبيهات والنشاط
        </h3>
        <div className="flex items-center gap-4 w-full sm:w-auto">
          {adminUnread > 0 && (
            <button onClick={markAllAdminRead} className="text-xs text-gold font-bold hover:underline whitespace-nowrap">تحديد الكل كمقروء</button>
          )}
          <div className="relative w-full sm:w-64">
            <Search className="absolute right-3 top-1/2 -translate-y-1/2 text-muted" size={16} />
            <input 
              type="text" 
              placeholder="بحث في التنبيهات..."
              value={notifSearch}
              onChange={(e) => setNotifSearch(e.target.value)}
              className="w-full pr-10 pl-4 py-2 bg-gray-50 dark:bg-white/5 border border-gold/10 rounded-xl text-xs outline-none focus:border-gold"
            />
          </div>
        </div>
      </div>
      <div className="space-y-3 sm:space-y-4">
        {notifications.filter(n => {
          const q = notifSearch.trim();
          if (!q) return true;
          return [n.title, n.message, n.user_name, n.submission_id].some(v => String(v || '').includes(q));
        }).map(n => (
          <div key={n.id} role="button" onClick={() => openAdminNotification(n)} className={`cursor-pointer flex items-start gap-2 sm:gap-4 p-2 sm:p-3 md:p-4 rounded-lg sm:rounded-xl md:rounded-2xl border hover:border-gold/30 transition-all group ${n.is_read ? 'bg-gray-50 dark:bg-white/5 border-gray-100 dark:border-white/10' : 'bg-gold/10 border-gold/30'}`}>
            <div className={`w-8 h-8 sm:w-10 sm:h-10 rounded-lg sm:rounded-xl flex items-center justify-center shrink-0 shadow-sm ${
              n.event === 'documents_submitted' ? 'bg-blue-100 text-blue-600' : 
              (n.event === 'contract_signed' || n.event === 'note_signed') ? 'bg-rose-100 text-rose-600 border border-rose-200' : 'bg-gold/10 text-gold'
            }`}>
              {n.event === 'documents_submitted' ? <RefreshCw size={16} /> : 
               (n.event === 'contract_signed' || n.event === 'note_signed') ? <PenTool size={16} /> : <Bell size={16} />}
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between mb-1 sm:mb-2 gap-0.5">
                <div className="flex items-center gap-2">
                  {!n.is_read && <span className="w-2 h-2 rounded-full bg-gold shrink-0" aria-label="غير مقروء"></span>}
                  <span className="text-xs sm:text-sm font-bold text-brand dark:text-gold">{n.user_name || 'تنبيه نظام'}</span>
                  <span className="hidden sm:inline w-1 h-1 rounded-full bg-gray-300"></span>
                  <span className="text-[9px] sm:text-[10px] text-muted">{n.title}</span>
                </div>
                <span className="text-[9px] sm:text-[10px] text-muted flex items-center gap-1">
                  <Calendar size={10} />
                  {new Date(n.created_at).toLocaleString('ar-SA')}
                </span>
              </div>
              <p className="text-[10px] sm:text-xs text-muted leading-relaxed">{n.message}</p>
            </div>
            <button onClick={(e) => archiveAdminNotification(e, n.id)} title="أرشفة" aria-label="أرشفة" className="p-1.5 sm:p-2 opacity-60 sm:opacity-0 group-hover:opacity-100 text-muted hover:text-rose-500 transition-all shrink-0">
              <Trash2 size={14} />
            </button>
          </div>
        ))}
        {notifications.length === 0 && <div className="py-6 text-center text-xs text-muted">لا توجد تنبيهات حالياً</div>}
      </div>
    </Card>
    </div>
  );

  const renderEmployees = () => (
    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <Card className="overflow-hidden">
        <div className="p-4 border-b border-gold/10 flex flex-col md:flex-row gap-4 items-center justify-between bg-gray-50/50 dark:bg-white/5">
          <div className="relative w-full md:w-96">
            <Search className="absolute right-3 top-1/2 -translate-y-1/2 text-muted" size={18} />
            <input 
              type="text" 
              placeholder="بحث باسم الموظف أو الرقم الوظيفي..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pr-9 pl-3 py-2 bg-white dark:bg-[#06010a] border border-gold/20 rounded-xl text-xs sm:text-sm focus:border-gold outline-none shadow-sm"
            />
          </div>
          <div className="flex items-center gap-2">
            <Button 
              onClick={() => setIsAddEmployeeOpen(true)}
              className="gap-2 bg-brand text-gold hover:bg-brand/90 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold shadow-md"
            >
              <UserPlus size={16} />
              <span>إضافة موظف جديد</span>
            </Button>
          </div>
        </div>

        {/* Desktop Table */}
        <div className="hidden md:block overflow-x-auto custom-scrollbar">
          <table className="w-full text-right border-collapse">
            <thead>
              <tr className="text-xs font-bold text-muted bg-gray-50 dark:bg-black/20 border-b border-gold/10">
                <th className="p-4 whitespace-nowrap">الموظف</th>
                <th className="p-4 whitespace-nowrap">الرقم الوظيفي</th>
                <th className="p-4 whitespace-nowrap">المسمى الوظيفي</th>
                <th className="p-4 whitespace-nowrap">البريد الإلكتروني</th>
                <th className="p-4 whitespace-nowrap">رقم الجوال</th>
                <th className="p-4 whitespace-nowrap">رقم الهوية</th>
                <th className="p-4 whitespace-nowrap">تاريخ التعيين</th>
                <th className="p-4 whitespace-nowrap">الحالة</th>
                <th className="p-4 whitespace-nowrap">الإجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gold/5">
              {employees
                .filter(emp => !searchTerm || emp.name.includes(searchTerm) || emp.employeeId.toLowerCase().includes(searchTerm.toLowerCase()))
                .map(emp => (
                <tr key={emp.id} className="hover:bg-gold/5 transition-colors group">
                  <td className="p-4 whitespace-nowrap">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-full bg-brand text-gold flex items-center justify-center font-bold text-xs">{emp.name[0]}</div>
                      <div className="text-sm font-bold text-brand dark:text-white group-hover:text-gold transition-colors">{emp.name}</div>
                    </div>
                  </td>
                  <td className="p-4 text-xs font-mono text-muted whitespace-nowrap">{emp.employeeId}</td>
                  <td className="p-4 text-xs font-bold text-brand dark:text-gold whitespace-nowrap">{emp.role}</td>
                  <td className="p-4 text-xs font-mono text-muted whitespace-nowrap" dir="ltr">{emp.email}</td>
                  <td className="p-4 text-xs font-mono text-brand dark:text-gray-300 whitespace-nowrap" dir="ltr">{emp.phone}</td>
                  <td className="p-4 text-xs font-mono text-muted whitespace-nowrap">{emp.nationalId}</td>
                  <td className="p-4 text-xs text-muted whitespace-nowrap">{emp.joinDate}</td>
                  <td className="p-4 whitespace-nowrap">
                    <span className={`text-[10px] font-bold px-3 py-1 rounded-full border ${emp.status === 'نشط' ? 'bg-emerald-50 text-emerald-600 border-emerald-200' : 'bg-amber-50 text-amber-600 border-amber-200'}`}>
                      {emp.status}
                    </span>
                  </td>
                  <td className="p-4 whitespace-nowrap">
                    <button 
                      onClick={() => {
                        setEmployees(employees.map(e => e.id === emp.id ? { ...e, status: e.status === 'نشط' ? 'إجازة' : 'نشط' } : e));
                      }}
                      className="px-2.5 py-1 rounded-lg text-xs bg-gray-100 hover:bg-gold/10 text-brand dark:text-gray-200 hover:text-gold transition-colors font-medium"
                    >
                      تبديل الحالة
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Mobile Cards */}
        <div className="md:hidden divide-y divide-gold/5">
          {employees
            .filter(emp => !searchTerm || emp.name.includes(searchTerm) || emp.employeeId.toLowerCase().includes(searchTerm.toLowerCase()))
            .map(emp => (
            <div key={emp.id} className="p-3 space-y-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-full bg-brand text-gold flex items-center justify-center font-bold text-xs">{emp.name[0]}</div>
                  <div>
                    <div className="text-xs font-bold text-brand dark:text-white">{emp.name}</div>
                    <div className="text-[10px] text-muted">{emp.role}</div>
                  </div>
                </div>
                <span className={`text-[9px] font-bold px-2 py-0.5 rounded-full border ${emp.status === 'نشط' ? 'bg-emerald-50 text-emerald-600 border-emerald-200' : 'bg-amber-50 text-amber-600 border-amber-200'}`}>
                  {emp.status}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2 text-[10px] pr-10 text-muted">
                <div>الرقم: <span className="font-mono text-brand dark:text-gold">{emp.employeeId}</span></div>
                <div>الهاتف: <span className="font-mono" dir="ltr">{emp.phone}</span></div>
              </div>
            </div>
          ))}
        </div>
      </Card>

      {/* Add Employee Modal */}
      {isAddEmployeeOpen && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className="bg-white dark:bg-[#12031a] rounded-2xl p-6 w-full max-w-md shadow-2xl border border-gold/20 space-y-4">
            <div className="flex items-center justify-between border-b border-gold/10 pb-3">
              <h3 className="font-bold text-brand dark:text-white text-base">إضافة موظف جديد</h3>
              <button onClick={() => setIsAddEmployeeOpen(false)} className="text-muted hover:text-rose-500"><X size={18} /></button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="text-xs font-bold text-muted block mb-1">الاسم الكامل</label>
                <input 
                  type="text" 
                  value={newEmployee.name} 
                  onChange={e => setNewEmployee({ ...newEmployee, name: e.target.value })} 
                  className="w-full px-3 py-2 text-xs bg-gray-50 dark:bg-white/5 border border-gold/20 rounded-xl outline-none focus:border-gold"
                  placeholder="محمد السعدون"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-muted block mb-1">المسمى الوظيفي</label>
                <select 
                  value={newEmployee.role} 
                  onChange={e => setNewEmployee({ ...newEmployee, role: e.target.value })}
                  className="w-full px-3 py-2 text-xs bg-gray-50 dark:bg-white/5 border border-gold/20 rounded-xl outline-none focus:border-gold"
                >
                  <option value="أخصائي معالجة وجدولة">أخصائي معالجة وجدولة</option>
                  <option value="أخصائي إعفاءات تمويلية">أخصائي إعفاءات تمويلية</option>
                  <option value="خدمة عملاء ومتابعة">خدمة عملاء ومتابعة</option>
                  <option value="مدير العمليات">مدير العمليات</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-xs font-bold text-muted block mb-1">رقم الجوال</label>
                  <input 
                    type="text" 
                    value={newEmployee.phone} 
                    onChange={e => setNewEmployee({ ...newEmployee, phone: e.target.value })} 
                    className="w-full px-3 py-2 text-xs bg-gray-50 dark:bg-white/5 border border-gold/20 rounded-xl outline-none focus:border-gold font-mono"
                    placeholder="05xxxxxxxx"
                    dir="ltr"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-muted block mb-1">رقم الهوية</label>
                  <input 
                    type="text" 
                    value={newEmployee.nationalId} 
                    onChange={e => setNewEmployee({ ...newEmployee, nationalId: e.target.value })} 
                    className="w-full px-3 py-2 text-xs bg-gray-50 dark:bg-white/5 border border-gold/20 rounded-xl outline-none focus:border-gold font-mono"
                    placeholder="10xxxxxxxx"
                  />
                </div>
              </div>
              <div>
                <label className="text-xs font-bold text-muted block mb-1">البريد الإلكتروني</label>
                <input 
                  type="email" 
                  value={newEmployee.email} 
                  onChange={e => setNewEmployee({ ...newEmployee, email: e.target.value })} 
                  className="w-full px-3 py-2 text-xs bg-gray-50 dark:bg-white/5 border border-gold/20 rounded-xl outline-none focus:border-gold font-mono"
                  placeholder="name@rifans.com.sa"
                  dir="ltr"
                />
              </div>
            </div>
            <div className="flex gap-2 pt-2">
              <Button 
                onClick={() => {
                  if (!newEmployee.name.trim()) return;
                  const newId = `emp-${Date.now()}`;
                  const empId = `EMP-${100 + employees.length + 1}`;
                  setEmployees([...employees, {
                    id: newId,
                    employeeId: empId,
                    name: newEmployee.name,
                    role: newEmployee.role,
                    email: newEmployee.email || `${empId.toLowerCase()}@rifans.com.sa`,
                    phone: newEmployee.phone || '05xxxxxxxx',
                    nationalId: newEmployee.nationalId || '10xxxxxxxx',
                    joinDate: new Date().toISOString().split('T')[0],
                    status: 'نشط'
                  }]);
                  setIsAddEmployeeOpen(false);
                  setNewEmployee({ name: '', role: 'أخصائي معالجة وجدولة', email: '', phone: '', nationalId: '' });
                }}
                className="flex-1 bg-brand text-gold py-2 rounded-xl text-xs font-bold shadow-md"
              >
                حفظ وإضافة
              </Button>
              <Button 
                variant="outline" 
                onClick={() => setIsAddEmployeeOpen(false)}
                className="py-2 px-4 rounded-xl text-xs font-bold"
              >
                إلغاء
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );

  const renderPermissions = () => {
    const currentRole = rolesList.find(r => r.id === selectedRoleId) || rolesList[0];

    const togglePerm = (permKey: string) => {
      setRolesList(rolesList.map(r => {
        if (r.id === selectedRoleId) {
          return {
            ...r,
            permissions: {
              ...r.permissions,
              [permKey]: !(r.permissions as any)[permKey]
            }
          };
        }
        return r;
      }));
      setPermissionSaved(true);
      setTimeout(() => setPermissionSaved(false), 2500);
    };

    return (
      <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
        {/* Roles Selection Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {rolesList.map(r => (
            <div
              key={r.id}
              onClick={() => setSelectedRoleId(r.id)}
              className={`p-4 rounded-2xl border transition-all cursor-pointer text-right ${selectedRoleId === r.id ? 'bg-brand text-white border-gold shadow-lg ring-2 ring-gold/30' : 'bg-white dark:bg-[#12031a] border-gold/10 hover:border-gold/30'}`}
            >
              <div className="flex items-center justify-between mb-2">
                <span className={`w-8 h-8 rounded-xl flex items-center justify-center font-bold text-xs ${selectedRoleId === r.id ? 'bg-gold text-brand' : 'bg-gold/10 text-gold'}`}>
                  <Lock size={16} />
                </span>
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${selectedRoleId === r.id ? 'bg-white/20 text-white' : 'bg-gray-100 dark:bg-white/5 text-muted'}`}>
                  {r.userCount} موظف
                </span>
              </div>
              <h4 className="text-sm font-bold mb-1">{r.name}</h4>
              <p className={`text-[11px] line-clamp-2 leading-relaxed ${selectedRoleId === r.id ? 'text-gray-200' : 'text-muted'}`}>{r.desc}</p>
            </div>
          ))}
        </div>

        {/* Permissions Matrix Card */}
        <Card className="p-4 sm:p-6 overflow-hidden">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between pb-4 border-b border-gold/10 gap-3 mb-6">
            <div>
              <h3 className="text-base font-bold text-brand dark:text-white flex items-center gap-2">
                <ShieldCheck className="text-gold" size={20} />
                <span>مصفوفة صلاحيات: {currentRole.name}</span>
              </h3>
              <p className="text-xs text-muted mt-0.5">{currentRole.desc}</p>
            </div>
            {permissionSaved && (
              <div className="px-3 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 text-xs font-bold border border-emerald-200 flex items-center gap-1.5 animate-in fade-in">
                <CheckCircle size={14} />
                <span>تم حفظ تعديل الصلاحية بنجاح</span>
              </div>
            )}
          </div>

          <div className="space-y-6">
            {/* Section 1: العملاء والملفات */}
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-gold mb-3 flex items-center gap-1.5">
                <Users size={14} />
                <span>إدارة العملاء والملفات</span>
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {[
                  { key: 'view_clients', label: 'استعراض سجلات العملاء والبيانات الشخصية' },
                  { key: 'edit_clients', label: 'تعديل بيانات العميل ورقم الملف' },
                  { key: 'delete_clients', label: 'حذف أو أرشفة ملفات العملاء' }
                ].map(item => (
                  <label key={item.key} className="flex items-center gap-3 p-3 rounded-xl bg-gray-50 dark:bg-white/5 border border-gold/10 cursor-pointer hover:border-gold/30 transition-all">
                    <input 
                      type="checkbox" 
                      checked={(currentRole.permissions as any)[item.key] ?? false} 
                      onChange={() => togglePerm(item.key)}
                      className="w-4 h-4 rounded text-gold focus:ring-gold accent-[#B78628]"
                    />
                    <span className="text-xs font-medium text-brand dark:text-gray-200">{item.label}</span>
                  </label>
                ))}
              </div>
            </div>

            {/* Section 2: الطلبات والمعالجة */}
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-gold mb-3 flex items-center gap-1.5">
                <FolderOpen size={14} />
                <span>إدارة ومعالجة الطلبات</span>
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {[
                  { key: 'view_requests', label: 'عرض طلبات الإعفاء والجدولة والخدمات' },
                  { key: 'edit_requests', label: 'تحديث حالات الطلبات والملاحظات' },
                  { key: 'approve_requests', label: 'الاعتماد النهائي وإغلاق الطلب' }
                ].map(item => (
                  <label key={item.key} className="flex items-center gap-3 p-3 rounded-xl bg-gray-50 dark:bg-white/5 border border-gold/10 cursor-pointer hover:border-gold/30 transition-all">
                    <input 
                      type="checkbox" 
                      checked={(currentRole.permissions as any)[item.key] ?? false} 
                      onChange={() => togglePerm(item.key)}
                      className="w-4 h-4 rounded text-gold focus:ring-gold accent-[#B78628]"
                    />
                    <span className="text-xs font-medium text-brand dark:text-gray-200">{item.label}</span>
                  </label>
                ))}
              </div>
            </div>

            {/* Section 3: العقود والمالية */}
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-gold mb-3 flex items-center gap-1.5">
                <CreditCard size={14} />
                <span>العقود والمالية</span>
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                {[
                  { key: 'view_contracts', label: 'استعراض العقود الإلكترونية' },
                  { key: 'send_contracts', label: 'إرسال عقود جديدة وتجديدها' },
                  { key: 'view_invoices', label: 'استعراض الفواتير والمدفوعات' },
                  { key: 'create_invoices', label: 'إصدار الفواتير وسندات الأمر' }
                ].map(item => (
                  <label key={item.key} className="flex items-center gap-3 p-3 rounded-xl bg-gray-50 dark:bg-white/5 border border-gold/10 cursor-pointer hover:border-gold/30 transition-all">
                    <input 
                      type="checkbox" 
                      checked={(currentRole.permissions as any)[item.key] ?? false} 
                      onChange={() => togglePerm(item.key)}
                      className="w-4 h-4 rounded text-gold focus:ring-gold accent-[#B78628]"
                    />
                    <span className="text-xs font-medium text-brand dark:text-gray-200">{item.label}</span>
                  </label>
                ))}
              </div>
            </div>

            {/* Section 4: الإدارة والسياسات */}
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-gold mb-3 flex items-center gap-1.5">
                <SlidersHorizontal size={14} />
                <span>إدارة النظام والرقابة</span>
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                {[
                  { key: 'manage_staff', label: 'إدارة وتعيين الموظفين' },
                  { key: 'manage_permissions', label: 'تعديل مصفوفة الصلاحيات' },
                  { key: 'view_audit', label: 'الاطلاع على سجل العمليات' },
                  { key: 'manage_settings', label: 'تعديل الإعدادات والرسوم' }
                ].map(item => (
                  <label key={item.key} className="flex items-center gap-3 p-3 rounded-xl bg-gray-50 dark:bg-white/5 border border-gold/10 cursor-pointer hover:border-gold/30 transition-all">
                    <input 
                      type="checkbox" 
                      checked={(currentRole.permissions as any)[item.key] ?? false} 
                      onChange={() => togglePerm(item.key)}
                      className="w-4 h-4 rounded text-gold focus:ring-gold accent-[#B78628]"
                    />
                    <span className="text-xs font-medium text-brand dark:text-gray-200">{item.label}</span>
                  </label>
                ))}
              </div>
            </div>
          </div>
        </Card>
      </div>
    );
  };

  const renderAuditLog = () => {
    const filteredLogs = auditLogs.filter(log => {
      const matchCat = auditFilterCategory === 'all' || log.category === auditFilterCategory;
      const matchSearch = !searchTerm || log.user.includes(searchTerm) || log.action.includes(searchTerm) || log.details.includes(searchTerm);
      return matchCat && matchSearch;
    });

    return (
      <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
        <Card className="overflow-hidden">
          <div className="p-4 border-b border-gold/10 flex flex-col md:flex-row gap-4 items-center justify-between bg-gray-50/50 dark:bg-white/5">
            <div className="relative w-full md:w-96">
              <Search className="absolute right-3 top-1/2 -translate-y-1/2 text-muted" size={18} />
              <input 
                type="text" 
                placeholder="بحث في سجل العمليات باسم الموظف أو الحدث..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pr-9 pl-3 py-2 bg-white dark:bg-[#06010a] border border-gold/20 rounded-xl text-xs sm:text-sm focus:border-gold outline-none shadow-sm"
              />
            </div>
            <div className="flex items-center gap-2">
              <select
                value={auditFilterCategory}
                onChange={(e) => setAuditFilterCategory(e.target.value)}
                className="bg-white dark:bg-[#06010a] border border-gold/20 rounded-xl px-3 py-2 text-xs outline-none focus:border-gold"
              >
                <option value="all">كافة العمليات</option>
                <option value="requests">تحديثات الطلبات</option>
                <option value="contracts">العقود والتواقيع</option>
                <option value="invoices">الفواتير</option>
                <option value="payments">المدفوعات</option>
                <option value="documents">المستندات</option>
                <option value="settings">الإعدادات</option>
              </select>
            </div>
          </div>

          {/* Desktop Table */}
          <div className="hidden md:block overflow-x-auto custom-scrollbar">
            <table className="w-full text-right border-collapse">
              <thead>
                <tr className="text-xs font-bold text-muted bg-gray-50 dark:bg-black/20 border-b border-gold/10">
                  <th className="p-4 whitespace-nowrap">رقم الحدث</th>
                  <th className="p-4 whitespace-nowrap">الإجراء</th>
                  <th className="p-4 whitespace-nowrap">المنفّذ</th>
                  <th className="p-4 whitespace-nowrap">الصفة / الدور</th>
                  <th className="p-4 whitespace-nowrap">التفاصيل</th>
                  <th className="p-4 whitespace-nowrap">التاريخ والوقت</th>
                  <th className="p-4 whitespace-nowrap">المصدر / IP</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gold/5">
                {filteredLogs.map(log => (
                  <tr key={log.id} className="hover:bg-gold/5 transition-colors group">
                    <td className="p-4 text-xs font-mono text-muted whitespace-nowrap">{log.id}</td>
                    <td className="p-4 whitespace-nowrap">
                      <span className="text-xs font-bold text-brand dark:text-gold">{log.action}</span>
                    </td>
                    <td className="p-4 text-xs font-bold text-brand dark:text-white whitespace-nowrap">{log.user}</td>
                    <td className="p-4 text-xs text-muted whitespace-nowrap">{log.role}</td>
                    <td className="p-4 text-xs text-brand dark:text-gray-300 max-w-md">{log.details}</td>
                    <td className="p-4 text-xs font-mono text-muted whitespace-nowrap">{new Date(log.timestamp).toLocaleString('ar-SA')}</td>
                    <td className="p-4 text-xs font-mono text-muted whitespace-nowrap" dir="ltr">{log.ip}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile Cards */}
          <div className="md:hidden divide-y divide-gold/5">
            {filteredLogs.map(log => (
              <div key={log.id} className="p-3 space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-brand dark:text-gold">{log.action}</span>
                  <span className="text-[10px] text-muted font-mono">{log.id}</span>
                </div>
                <p className="text-[11px] text-brand dark:text-gray-300">{log.details}</p>
                <div className="flex items-center justify-between text-[10px] text-muted pt-1">
                  <span>بواسطة: <strong className="text-brand dark:text-white">{log.user}</strong> ({log.role})</span>
                  <span>{new Date(log.timestamp).toLocaleTimeString('ar-SA')}</span>
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>
    );
  };

  const renderSettings = () => (
    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
      {settingsSavedToast && (
        <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 border border-emerald-200 text-sm font-bold flex items-center justify-between animate-in fade-in">
          <div className="flex items-center gap-2">
            <CheckCircle size={18} />
            <span>تم حفظ وتحديث إعدادات النظام بنجاح</span>
          </div>
          <button onClick={() => setSettingsSavedToast(false)}><X size={16} /></button>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Section 1: بيانات المنشأة والتراخيص */}
        <Card className="p-4 sm:p-6 space-y-4">
          <div className="flex items-center gap-2 pb-3 border-b border-gold/10 text-brand dark:text-white font-bold text-sm">
            <FileText className="text-gold" size={18} />
            <span>بيانات المنشأة والتراخيص الرسمية</span>
          </div>
          <div className="space-y-3">
            <div>
              <label className="text-xs font-bold text-muted block mb-1">الاسم التجاري الرسمي</label>
              <input 
                type="text" 
                value={systemSettings.companyName}
                onChange={e => setSystemSettings({ ...systemSettings, companyName: e.target.value })}
                className="w-full px-3 py-2 text-xs bg-gray-50 dark:bg-white/5 border border-gold/20 rounded-xl outline-none focus:border-gold font-medium"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-bold text-muted block mb-1">السجل التجاري</label>
                <input 
                  type="text" 
                  value={systemSettings.commercialRegistration}
                  onChange={e => setSystemSettings({ ...systemSettings, commercialRegistration: e.target.value })}
                  className="w-full px-3 py-2 text-xs bg-gray-50 dark:bg-white/5 border border-gold/20 rounded-xl outline-none focus:border-gold font-mono"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-muted block mb-1">ترخيص البنك المركزي</label>
                <input 
                  type="text" 
                  value={systemSettings.licenseNumber}
                  onChange={e => setSystemSettings({ ...systemSettings, licenseNumber: e.target.value })}
                  className="w-full px-3 py-2 text-xs bg-gray-50 dark:bg-white/5 border border-gold/20 rounded-xl outline-none focus:border-gold font-mono"
                />
              </div>
            </div>
            <div>
              <label className="text-xs font-bold text-muted block mb-1">الرقم الضريبي (ZATCA)</label>
              <input 
                type="text" 
                value={systemSettings.taxNumber}
                onChange={e => setSystemSettings({ ...systemSettings, taxNumber: e.target.value })}
                className="w-full px-3 py-2 text-xs bg-gray-50 dark:bg-white/5 border border-gold/20 rounded-xl outline-none focus:border-gold font-mono"
              />
            </div>
          </div>
        </Card>

        {/* Section 2: الإعدادات المالية والضريبية */}
        <Card className="p-4 sm:p-6 space-y-4">
          <div className="flex items-center gap-2 pb-3 border-b border-gold/10 text-brand dark:text-white font-bold text-sm">
            <CreditCard className="text-gold" size={18} />
            <span>الإعدادات المالية والحسابات البنكية</span>
          </div>
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-bold text-muted block mb-1">نسبة ضريبة القيمة المضافة (%)</label>
                <input 
                  type="number" 
                  value={systemSettings.vatRate}
                  onChange={e => setSystemSettings({ ...systemSettings, vatRate: Number(e.target.value) })}
                  className="w-full px-3 py-2 text-xs bg-gray-50 dark:bg-white/5 border border-gold/20 rounded-xl outline-none focus:border-gold font-mono font-bold"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-muted block mb-1">البنك المعتمد للتحويلات</label>
                <input 
                  type="text" 
                  value={systemSettings.bankName}
                  onChange={e => setSystemSettings({ ...systemSettings, bankName: e.target.value })}
                  className="w-full px-3 py-2 text-xs bg-gray-50 dark:bg-white/5 border border-gold/20 rounded-xl outline-none focus:border-gold"
                />
              </div>
            </div>
            <div>
              <label className="text-xs font-bold text-muted block mb-1">رقم الآيبان (IBAN)</label>
              <input 
                type="text" 
                value={systemSettings.ibanNumber}
                onChange={e => setSystemSettings({ ...systemSettings, ibanNumber: e.target.value })}
                className="w-full px-3 py-2 text-xs bg-gray-50 dark:bg-white/5 border border-gold/20 rounded-xl outline-none focus:border-gold font-mono text-left"
                dir="ltr"
              />
            </div>
            <div className="pt-2 flex items-center justify-between">
              <span className="text-xs font-medium text-brand dark:text-gray-200">تطبيق الضريبة آلياً على الفواتير</span>
              <input 
                type="checkbox" 
                checked={systemSettings.vatEnabled}
                onChange={e => setSystemSettings({ ...systemSettings, vatEnabled: e.target.checked })}
                className="w-4 h-4 rounded text-gold focus:ring-gold accent-[#B78628]"
              />
            </div>
          </div>
        </Card>

        {/* Section 3: قنوات الدعم والتواصل */}
        <Card className="p-4 sm:p-6 space-y-4">
          <div className="flex items-center gap-2 pb-3 border-b border-gold/10 text-brand dark:text-white font-bold text-sm">
            <Phone className="text-gold" size={18} />
            <span>قنوات خدمة العملاء والتواصل</span>
          </div>
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-bold text-muted block mb-1">الرقم الموحد</label>
                <input 
                  type="text" 
                  value={systemSettings.supportPhone}
                  onChange={e => setSystemSettings({ ...systemSettings, supportPhone: e.target.value })}
                  className="w-full px-3 py-2 text-xs bg-gray-50 dark:bg-white/5 border border-gold/20 rounded-xl outline-none focus:border-gold font-mono"
                  dir="ltr"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-muted block mb-1">رقم الواتساب</label>
                <input 
                  type="text" 
                  value={systemSettings.whatsappNumber}
                  onChange={e => setSystemSettings({ ...systemSettings, whatsappNumber: e.target.value })}
                  className="w-full px-3 py-2 text-xs bg-gray-50 dark:bg-white/5 border border-gold/20 rounded-xl outline-none focus:border-gold font-mono"
                  dir="ltr"
                />
              </div>
            </div>
            <div>
              <label className="text-xs font-bold text-muted block mb-1">البريد الإلكتروني للعناية بالعملاء</label>
              <input 
                type="email" 
                value={systemSettings.supportEmail}
                onChange={e => setSystemSettings({ ...systemSettings, supportEmail: e.target.value })}
                className="w-full px-3 py-2 text-xs bg-gray-50 dark:bg-white/5 border border-gold/20 rounded-xl outline-none focus:border-gold font-mono"
                dir="ltr"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-muted block mb-1">أوقات وساعات العمل</label>
              <input 
                type="text" 
                value={systemSettings.workingHours}
                onChange={e => setSystemSettings({ ...systemSettings, workingHours: e.target.value })}
                className="w-full px-3 py-2 text-xs bg-gray-50 dark:bg-white/5 border border-gold/20 rounded-xl outline-none focus:border-gold"
              />
            </div>
          </div>
        </Card>

        {/* Section 4: إعدادات الأمان والتوثيق */}
        <Card className="p-4 sm:p-6 space-y-4">
          <div className="flex items-center gap-2 pb-3 border-b border-gold/10 text-brand dark:text-white font-bold text-sm">
            <Lock className="text-gold" size={18} />
            <span>سياسات الأمان والتوقيع الرقمي</span>
          </div>
          <div className="space-y-3 pt-2">
            <label className="flex items-center justify-between p-3 rounded-xl bg-gray-50 dark:bg-white/5 border border-gold/10 cursor-pointer">
              <span className="text-xs font-medium text-brand dark:text-gray-200">إلزامية التحقق برمز OTP عند توقيع العقود</span>
              <input 
                type="checkbox" 
                checked={systemSettings.requireOtpOnSign}
                onChange={e => setSystemSettings({ ...systemSettings, requireOtpOnSign: e.target.checked })}
                className="w-4 h-4 rounded text-gold focus:ring-gold accent-[#B78628]"
              />
            </label>
            <label className="flex items-center justify-between p-3 rounded-xl bg-gray-50 dark:bg-white/5 border border-gold/10 cursor-pointer">
              <span className="text-xs font-medium text-brand dark:text-gray-200">إرسال تنبيهات ورسائل تذكير تلقائية بالتوقيع</span>
              <input 
                type="checkbox" 
                checked={systemSettings.autoContractReminders}
                onChange={e => setSystemSettings({ ...systemSettings, autoContractReminders: e.target.checked })}
                className="w-4 h-4 rounded text-gold focus:ring-gold accent-[#B78628]"
              />
            </label>
            <div className="pt-4">
              <Button 
                onClick={() => {
                  setSettingsSavedToast(true);
                  setTimeout(() => setSettingsSavedToast(false), 3000);
                }}
                className="w-full bg-brand text-gold py-2.5 rounded-xl font-bold text-xs shadow-md"
              >
                حفظ التغييرات
              </Button>
            </div>
          </div>
        </Card>
      </div>
    </div>
  );

  const renderOverlays = () => (
    <div className="relative z-[260]">
      {/* Request Details Modal */}
      <AnimatePresence>
        {selectedSubmission && (
          <div className="fixed inset-0 z-[110] flex items-start sm:items-center justify-center p-0 sm:p-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-brand/40 backdrop-blur-md" 
              onClick={() => setSelectedSubmission(null)} 
            />
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="relative w-full sm:w-[95%] max-w-6xl max-h-screen sm:max-h-[92vh] bg-white dark:bg-[#12031a] rounded-none sm:rounded-[32px] shadow-2xl overflow-hidden flex flex-col"
            >
              {/* Modal Header */}
              <div className="p-3 sm:p-5 border-b border-gold/10 flex items-center justify-between bg-brand text-white">
                <div className="flex items-center gap-2 sm:gap-4">
                  <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl bg-white/10 flex items-center justify-center text-gold border border-white/10">
                    <FileText size={16} />
                  </div>
                  <div>
                    <h2 className="text-sm sm:text-lg font-bold">تفاصيل الطلب: {selectedSubmission.id}</h2>
                    <div className="flex items-center gap-2 mt-0.5">
                      <span className={`text-[7px] sm:text-[9px] font-bold px-1.5 py-0.5 rounded-full border ${getStatusColor(selectedSubmission.status)}`}>
                        {getStatusLabel(selectedSubmission.status)}
                      </span>
                      <span className="text-[7px] sm:text-[9px] text-gold/80">
                        {selectedSubmission.type === 'waive_request' ? 'طلب إعفاء' : 
                         selectedSubmission.type === 'rescheduling_request' ? 'إعادة جدولة' : 
                         selectedSubmission.type === 'service_request' ? 'طلب خدمة' : 'طلب'}
                      </span>
                    </div>
                  </div>
                </div>
                <button onClick={() => setSelectedSubmission(null)} className="w-7 h-7 sm:w-9 sm:h-9 rounded-lg bg-white/10 flex items-center justify-center hover:bg-white/20 transition-all">
                  <X size={14} />
                </button>
              </div>

              {/* Modal Body */}
              <div className="flex-1 overflow-y-auto p-3 sm:p-6 custom-scrollbar" dir="rtl">
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-6">
                  {/* Left Column: Client & Request Info */}
                  <div className="lg:col-span-2 space-y-8">
                    {/* Client Info Card */}
                    <div className="space-y-4">
                      <h3 className="text-sm font-bold text-brand dark:text-gold flex items-center gap-2">
                        <Users size={18} />
                        بيانات العميل
                      </h3>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <InfoItem icon={<Users size={14} />} label="الاسم الكامل" value={selectedSubmission.user_name} />
                        <InfoItem icon={<Mail size={14} />} label="البريد الإلكتروني" value={selectedSubmission.user_email} />
                        <InfoItem icon={<Phone size={14} />} label="رقم الجوال" value={selectedSubmission.data?.mobile} isLtr />
                        <InfoItem icon={<IdCard size={14} />} label="رقم الهوية" value={selectedSubmission.data?.nationalId} />
                        <InfoItem icon={<MapPin size={14} />} label="المنطقة / المدينة" value={`${selectedSubmission.data?.region} - ${selectedSubmission.data?.city}`} />
                        <InfoItem icon={<Briefcase size={14} />} label="الحالة الوظيفية" value={selectedSubmission.data?.jobStatus} />
                      </div>
                    </div>

                    {/* Financial Info Card */}
                    <div className="space-y-4">
                      <h3 className="text-sm font-bold text-brand dark:text-gold flex items-center gap-2">
                        <CreditCard size={18} />
                        التفاصيل المالية
                      </h3>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <InfoItem icon={<Briefcase size={14} />} label="الجهة التمويلية" value={selectedSubmission.data?.bank} />
                        <InfoItem icon={<TrendingUp size={14} />} label="إجمالي الالتزامات" value={`${formatAmount(selectedSubmission.data?.totalAmount)} ر.س`} isBold />
                        <InfoItem 
                          icon={<Calendar size={14} />} 
                          label="تاريخ التقديم" 
                          value={(selectedSubmission.created_at || selectedSubmission.timestamp) ? new Date(selectedSubmission.created_at || selectedSubmission.timestamp).toLocaleString('ar-SA') : '---'} 
                        />
                        <InfoItem icon={<Hash size={14} />} label="رقم الطلب" value={selectedSubmission.id} />
                      </div>
                    </div>

                    {/* Products Table */}
                    {selectedSubmission.data?.products && Array.isArray(selectedSubmission.data.products) && (
                      <div className="space-y-4">
                        <h3 className="text-sm font-bold text-brand dark:text-gold">المنتجات والالتزامات</h3>
                        <div className="bg-gray-50 dark:bg-white/5 rounded-2xl border border-gold/10 overflow-hidden">
                          <table className="w-full text-right text-xs">
                            <thead>
                              <tr className="bg-gold/5 text-muted font-bold">
                                <th className="p-3">نوع المنتج</th>
                                <th className="p-3">رقم الحساب</th>
                                <th className="p-3">المبلغ</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-gold/5">
                              {selectedSubmission.data.products.map((p: any, i: number) => (
                                <tr key={i}>
                                  <td className="p-3 text-brand dark:text-white">{p.type}</td>
                                  <td className="p-3 text-muted font-mono">{p.accountNumber || '---'}</td>
                                  <td className="p-3 font-bold text-brand dark:text-white">{formatAmount(p.amount)} ر.س</td>
                                </tr>
                              ))}
                            </tbody>
                            <tfoot>
                              <tr className="bg-brand/5 dark:bg-gold/10 border-t-2 border-gold/20">
                                <td colSpan={2} className="p-3 text-sm font-black text-brand dark:text-gold text-right">المبلغ الإجمالي</td>
                                <td className="p-3 text-sm font-black text-brand dark:text-gold">
                                  {formatAmount(selectedSubmission.data.products.reduce((acc: number, p: any) => acc + (parseFloat(p.amount || '0')), 0))} ر.س
                                </td>
                              </tr>
                            </tfoot>
                          </table>
                        </div>
                      </div>
                    )}

                    {/* Attachments */}
                    {(() => {
                      const known = new Set(['mobile','nationalId','region','city','jobStatus','bank','totalAmount','products','attachments','signature','firstName','lastName','fullName','email']);
                      const labels: Record<string,string> = { currentAccountNumber: 'رقم الحساب الجاري', seizedAmount: 'المبلغ المحجوز', notes: 'ملاحظات', description: 'الوصف', salary: 'الراتب', age: 'العمر', serviceType: 'نوع الخدمة' };
                      const rest = Object.entries(selectedSubmission.data || {}).filter(([k, v]) => !known.has(k) && v !== null && v !== '' && typeof v !== 'object');
                      const extraText = selectedSubmission.details;
                      if (rest.length === 0 && !extraText) return null;
                      return (
                        <div className="space-y-3">
                          <h3 className="text-sm font-bold text-brand dark:text-gold">بيانات إضافية</h3>
                          <div className="grid grid-cols-2 gap-2">
                            {rest.map(([k, v]) => (
                              <InfoItem key={k} icon={<Hash size={14} />} label={labels[k] || k} value={String(v)} />
                            ))}
                          </div>
                          {extraText && <div className="p-3 rounded-xl bg-gray-50 dark:bg-white/5 text-xs text-brand dark:text-white whitespace-pre-wrap">{extraText}</div>}
                        </div>
                      );
                    })()}

                    {((selectedSubmission.data?.attachments && Array.isArray(selectedSubmission.data.attachments) && selectedSubmission.data.attachments.length > 0) || 
                      (selectedSubmission.files && Array.isArray(selectedSubmission.files) && selectedSubmission.files.length > 0)) && (
                      <div className="space-y-4">
                        <h3 className="text-sm font-bold text-brand dark:text-gold">المرفقات والمستندات</h3>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          {/* Display files from standard 'files' array */}
                          {selectedSubmission.files && Array.isArray(selectedSubmission.files) && selectedSubmission.files.map((file: any, i: number) => (
                            <div key={`file-${i}`} className="flex items-center justify-between bg-gray-50 dark:bg-white/5 p-4 rounded-2xl border border-gold/10 hover:border-gold/30 transition-all group">
                              <div className="flex items-center gap-3">
                                <div className="w-10 h-10 rounded-xl bg-gold/10 text-gold flex items-center justify-center">
                                  <Download size={18} />
                                </div>
                                <div className="min-w-0">
                                  <div className="text-xs font-bold text-brand dark:text-white truncate">{file.type || file.fileName || file.name || 'مرفق'}</div>
                                  <div className="text-[10px] text-muted truncate">{file.fileName || file.name || 'ملف'}</div>
                                </div>
                              </div>
                              <a href={file.filePath || file.path || file.publicUrl || file.url} target="_blank" rel="noopener noreferrer" className="text-xs text-gold font-bold hover:underline">عرض</a>
                            </div>
                          ))}
                          
                          {/* Display files from 'data.attachments' (legacy or specific format) */}
                          {selectedSubmission.data?.attachments && Array.isArray(selectedSubmission.data.attachments) && selectedSubmission.data.attachments.map((att: any, i: number) => (
                            <div key={`att-${i}`} className="flex items-center justify-between bg-gray-50 dark:bg-white/5 p-4 rounded-2xl border border-gold/10 hover:border-gold/30 transition-all group">
                              <div className="flex items-center gap-3">
                                <div className="w-10 h-10 rounded-xl bg-gold/10 text-gold flex items-center justify-center">
                                  <Download size={18} />
                                </div>
                                <div className="min-w-0">
                                  <div className="text-xs font-bold text-brand dark:text-white truncate">{att.type || att.fileName}</div>
                                  <div className="text-[10px] text-muted truncate">{att.fileName}</div>
                                </div>
                              </div>
                              <a href={att.content} download={att.fileName} className="text-xs text-gold font-bold hover:underline">تحميل</a>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Signature */}
                    {selectedSubmission.data?.signature && (
                      <div className="space-y-4">
                        <h3 className="text-sm font-bold text-brand dark:text-gold">توقيع العميل</h3>
                        <div className="bg-gray-50 dark:bg-white/5 p-4 rounded-2xl border border-gold/10 flex flex-col items-center">
                          <img 
                            src={selectedSubmission.data.signature} 
                            alt="توقيع العميل" 
                            className="max-h-[120px] object-contain bg-white rounded-lg p-2 border border-gray-100"
                            referrerPolicy="no-referrer"
                          />
                          <div className="mt-2 text-[10px] text-muted font-bold">تم التوقيع إلكترونياً عند تقديم الطلب</div>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Right Column: History & Actions */}
                  <div className="space-y-8">
                    {/* Status Update Card */}
                    <div className="bg-gray-50 dark:bg-white/5 p-6 rounded-[24px] border border-gold/10 space-y-4">
                      <h3 className="text-sm font-bold text-brand dark:text-gold">إجراءات الطلب</h3>
                      <div className="space-y-3">
                        <select 
                          value={selectedSubmission.status}
                          onChange={(e) => {
                            const newStatus = e.target.value;
                            const comment = prompt('أدخل ملاحظة لهذا التحديث (اختياري):') || '';
                            updateStatus(selectedSubmission.id, newStatus, comment);
                          }}
                          className={`w-full text-sm font-bold px-4 py-3 rounded-xl border outline-none shadow-sm transition-all ${getStatusColor(selectedSubmission.status)}`}
                        >
                          <option value="pending">جديد</option>
                          <option value="processing">قيد المعالجة</option>
                          <option value="contract_signature">بانتظار التوقيع</option>
                          <option value="completed">مكتملة</option>
                          <option value="on_hold">متوقفة</option>
                          {['executing','rejected'].includes(selectedSubmission.status) && (
                            <option value={selectedSubmission.status}>{getStatusLabel(selectedSubmission.status)}</option>
                          )}
                        </select>
                        
                        <button 
                          onClick={() => sendContract((selectedSubmission.user_id ?? selectedSubmission.userId), selectedSubmission.id)}
                          className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-brand text-gold rounded-xl text-sm font-bold hover:bg-brand/90 transition-all shadow-lg"
                        >
                          <PenTool size={18} />
                          إرسال العقد للتوقيع
                        </button>

                        {contracts.some(c => c.submission_id === selectedSubmission.id) && (
                          <button 
                            onClick={() => {
                              const contract = contracts.find(c => c.submission_id === selectedSubmission.id);
                              setSelectedContract(contract);
                            }}
                            className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-gold/10 text-gold rounded-xl text-sm font-bold hover:bg-gold/20 transition-all border border-gold/20"
                          >
                            <FileCheck size={18} />
                            عرض العقد الموثق
                          </button>
                        )}

                        <button 
                          onClick={() => sendInvoice((selectedSubmission.user_id ?? selectedSubmission.userId), selectedSubmission.id)}
                          className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-gold text-brand rounded-xl text-sm font-bold hover:bg-gold/90 transition-all shadow-lg"
                        >
                          <FileText size={18} />
                          إرسال فاتورة الطلب
                        </button>

                        <button 
                          onClick={() => sendPromissory((selectedSubmission.user_id ?? selectedSubmission.userId), selectedSubmission.id)}
                          className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-brand text-gold border-2 border-gold rounded-xl text-sm font-bold hover:bg-brand/90 transition-all shadow-lg"
                        >
                          <ScrollText size={18} />
                          إرسال سند لأمر
                        </button>

                        <button
                          onClick={async () => {
                            const uid = selectedSubmission.user_id ?? selectedSubmission.userId;
                            const what = prompt('اكتب المستندات المطلوبة من العميل:');
                            if (!what || !uid) return;
                            try {
                              const { createOpenRequest } = await import('../../lib/openRequestsApi');
                              await createOpenRequest({
                                userId: String(uid),
                                title: `مستندات مطلوبة للطلب ${selectedSubmission.id}`,
                                description: what,
                                fields: [{ id: 'docs', label: what, type: 'attachment', required: true }],
                                createdBy: authUser?.id ? String(authUser.id) : undefined,
                              });
                              await fetchAllData();
                              alert('تم إرسال طلب المستندات للعميل');
                            } catch (e) { console.error(e); alert('تعذر إرسال طلب المستندات'); }
                          }}
                          className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-gold/10 text-gold rounded-xl text-sm font-bold hover:bg-gold/20 transition-all border border-gold/20"
                        >
                          <FileText size={18} />
                          طلب مستندات من العميل
                        </button>

                        <button
                          onClick={async () => {
                            const note = prompt('اكتب الملاحظة الإدارية:');
                            if (!note) return;
                            try {
                              const { supabase } = await import('@/integrations/supabase/client');
                              const { error } = await supabase.from('request_history').insert({
                                id: `HIST-${Date.now()}`, request_id: selectedSubmission.id,
                                status: 'admin_note', comment: note,
                                changed_by: authUser?.id ? String(authUser.id) : null,
                              });
                              if (error) throw error;
                              fetchSubmissionHistory(selectedSubmission.id);
                            } catch (e) { console.error(e); alert('تعذر حفظ الملاحظة'); }
                          }}
                          className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-gray-100 dark:bg-white/10 text-brand dark:text-white rounded-xl text-sm font-bold hover:bg-gray-200 transition-all border border-gray-200 dark:border-white/10"
                        >
                          <PenTool size={18} />
                          إضافة ملاحظة إدارية
                        </button>
                      </div>
                    </div>

                    {/* History Timeline */}
                    <div className="space-y-4">
                      <h3 className="text-sm font-bold text-brand dark:text-gold flex items-center gap-2">
                        <History size={18} />
                        سجل التحديثات
                      </h3>
                      <div className="relative pr-4 space-y-6">
                        <div className="absolute top-0 bottom-0 right-0 w-[2px] bg-gold/20"></div>
                        {isHistoryLoading ? (
                          <div className="text-right py-4 text-xs text-muted">جاري تحميل السجل...</div>
                        ) : (
                          submissionHistory.map((h, i) => (
                            <div key={h.id} className="relative pr-6">
                              <div className="absolute top-1 right-[-5px] w-[12px] h-[12px] rounded-full bg-gold border-2 border-white dark:border-[#12031a] z-10"></div>
                              <div className="text-xs font-bold text-brand dark:text-white mb-0.5">
                                {h.status === 'admin_note' ? 'ملاحظة إدارية' : getStatusLabel(h.status)}
                              </div>
                              <div className="text-[10px] text-muted mb-1">{h.comment}</div>
                              <div className="flex items-center justify-between text-[9px] text-muted/70">
                                <span>بواسطة: {h.changed_by_name || 'مدير'}</span>
                                <span>{new Date(h.created_at).toLocaleString('ar-SA')}</span>
                              </div>
                            </div>
                          ))
                        )}
                        {submissionHistory.length === 0 && !isHistoryLoading && (
                          <div className="text-[10px] text-muted italic">لا يوجد سجل تحديثات حالياً</div>
                        )}
                      </div>
                     </div>

                     {/* Client Contracts for this submission */}
                     {contracts.filter(c => c.submission_id === selectedSubmission.id).length > 0 && (
                       <div className="space-y-4">
                         <h3 className="text-sm font-bold text-brand dark:text-gold flex items-center gap-2">
                           <PenTool size={18} />
                           عقود العميل
                         </h3>
                         <div className="space-y-3">
                           {contracts.filter(c => c.submission_id === selectedSubmission.id).map(c => (
                             <div key={c.id} className="bg-gray-50 dark:bg-white/5 p-4 rounded-2xl border border-gold/10 hover:border-gold/30 transition-all">
                               <div className="flex items-center justify-between mb-2">
                                 <span className="text-xs font-bold text-brand dark:text-white">عقد رقم {c.file_number || c.id}</span>
                                 <span className={`text-[9px] font-bold px-2 py-0.5 rounded-full border ${c.signed_at ? 'bg-emerald-50 text-emerald-600 border-emerald-100' : 'bg-amber-50 text-amber-600 border-amber-100'}`}>
                                   {c.signed_at ? 'تم التوقيع' : 'بانتظار التوقيع'}
                                 </span>
                               </div>
                               <div className="text-[10px] text-muted space-y-1">
                                 <div>نوع العقد: {c.type === 'waive_request' ? 'عقد إعفاء' : c.type === 'rescheduling_request' ? 'عقد جدولة' : 'عقد خدمة'}</div>
                                 <div>تاريخ الإرسال: {new Date(c.created_at).toLocaleDateString('ar-SA')}</div>
                                 {c.signed_at && <div>تاريخ التوقيع: {new Date(c.signed_at).toLocaleString('ar-SA')}</div>}
                               </div>
                               <button 
                                 onClick={() => setSelectedContract(c)}
                                 className="mt-2 w-full flex items-center justify-center gap-2 px-3 py-2 bg-gold/10 text-gold rounded-xl text-xs font-bold hover:bg-gold/20 transition-all border border-gold/20"
                               >
                                 <Eye size={14} />
                                 عرض العقد
                               </button>
                             </div>
                           ))}
                         </div>
                       </div>
                     )}

                     {/* Client Invoices for this submission */}
                     {adminInvoices.filter(inv => inv.submission_id === selectedSubmission.id).length > 0 && (
                       <div className="space-y-4">
                         <h3 className="text-sm font-bold text-brand dark:text-gold flex items-center gap-2">
                           <CreditCard size={18} />
                           فواتير العميل
                         </h3>
                         <div className="space-y-3">
                           {adminInvoices.filter(inv => inv.submission_id === selectedSubmission.id).map(inv => (
                             <div key={inv.id} className="bg-gray-50 dark:bg-white/5 p-4 rounded-2xl border border-gold/10 hover:border-gold/30 transition-all">
                               <div className="flex items-center justify-between mb-2">
                                 <span className="text-xs font-bold text-brand dark:text-white">فاتورة رقم {inv.id}</span>
                                 <span className={`text-[9px] font-bold px-2 py-0.5 rounded-full border ${inv.status === 'paid' ? 'bg-emerald-50 text-emerald-600 border-emerald-100' : 'bg-amber-50 text-amber-600 border-amber-100'}`}>
                                   {inv.status === 'paid' ? 'مسددة' : 'بانتظار السداد'}
                                 </span>
                               </div>
                               <div className="text-[10px] text-muted space-y-1">
                                 <div>المبلغ: <span className="font-bold text-brand dark:text-white">{formatAmount(inv.amount)} ر.س</span></div>
                                 <div>نوع الخدمة: {inv.type === 'rescheduling_request' ? 'إعادة جدولة' : inv.type === 'seized_amounts_request' ? 'مبالغ محجوزة' : 'إعفاء'}</div>
                                 <div>تاريخ الإصدار: {new Date(inv.created_at).toLocaleDateString('ar-SA')}</div>
                                 {inv.paid_at && <div>تاريخ السداد: {new Date(inv.paid_at).toLocaleDateString('ar-SA')}</div>}
                               </div>
                             </div>
                           ))}
                         </div>
                       </div>
                     )}
                   </div>
                </div>
              </div>

              {/* Modal Footer */}
              <div className="p-6 border-t border-gold/10 bg-gray-50 dark:bg-black/20 flex items-center justify-end">
                <Button onClick={() => setSelectedSubmission(null)} variant="outline">إغلاق</Button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Client File — full-page (mobile + desktop) */}


      {/* Contract View — نفس مصدر عقد العميل (شاشة/طباعة/PDF) */}
      {selectedContract && (
        <div className="fixed inset-0 z-[120] overflow-y-auto bg-white">
          <ContractPage submissionId={selectedContract.submission_id} onClose={() => setSelectedContract(null)} />
        </div>
      )}

      {/* Confirmation Modal for Sending Contract */}
      <AnimatePresence>
        {isConfirmingSendContract && (
          <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-brand/60 backdrop-blur-md" 
              onClick={() => setIsConfirmingSendContract(false)} 
            />
            <motion.div 
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="relative w-full max-w-md bg-white dark:bg-[#12031a] rounded-[32px] shadow-2xl overflow-hidden p-8 text-right"
            >
              <div className="w-20 h-20 bg-gold/10 rounded-full flex items-center justify-center mx-auto mb-6 text-gold">
                <PenTool size={40} />
              </div>
              <h3 className="text-xl font-bold text-brand dark:text-white mb-4">تأكيد إرسال العقد</h3>
              <p className="text-muted mb-8">هل ترغب بإرسال العقد للعميل؟</p>
              
              <div className="flex items-center gap-4">
                <Button 
                  onClick={handleConfirmSendContract}
                  className="flex-1 bg-brand text-gold py-4 rounded-2xl font-bold shadow-lg shadow-brand/20"
                >
                  إرسال
                </Button>
                <Button 
                  onClick={() => setIsConfirmingSendContract(false)}
                  variant="outline"
                  className="flex-1 py-4 rounded-2xl font-bold border-gray-200"
                >
                  إلغاء
                </Button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Confirmation Modal for Sending Invoice */}
      <AnimatePresence>
        {isConfirmingSendInvoice && (
          <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-brand/60 backdrop-blur-md" 
              onClick={() => setIsConfirmingSendInvoice(false)} 
            />
            <motion.div 
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="relative w-full max-w-md bg-white dark:bg-[#12031a] rounded-[32px] shadow-2xl overflow-hidden p-8 text-right"
            >
              <div className="w-20 h-20 bg-gold/10 rounded-full flex items-center justify-center mx-auto mb-6 text-gold">
                <FileText size={40} />
              </div>
              <h3 className="text-xl font-bold text-brand dark:text-white mb-4">تأكيد إرسال الفاتورة</h3>
              <p className="text-muted mb-8">هل ترغب بإرسال فاتورة الطلب للعميل؟ سيتم احتساب الأتعاب تلقائياً حسب نوع الخدمة.</p>
              
              <div className="flex items-center gap-4">
                <Button 
                  onClick={handleConfirmSendInvoice}
                  className="flex-1 bg-gold text-brand py-4 rounded-2xl font-bold shadow-lg shadow-gold/20"
                >
                  إرسال الفاتورة
                </Button>
                <Button 
                  onClick={() => setIsConfirmingSendInvoice(false)}
                  variant="outline"
                  className="flex-1 py-4 rounded-2xl font-bold border-gray-200"
                >
                  إلغاء
                </Button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Confirmation Modal for Sending Promissory Note */}
      <AnimatePresence>
        {isConfirmingSendPromissory && (
          <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              className="absolute inset-0 bg-brand/60 backdrop-blur-md" onClick={() => setIsConfirmingSendPromissory(false)} />
            <motion.div initial={{ opacity: 0, scale: 0.95, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="relative w-full max-w-md bg-white dark:bg-[#12031a] rounded-[32px] shadow-2xl overflow-hidden p-8 text-right">
              <div className="w-20 h-20 bg-brand/10 rounded-full flex items-center justify-center mx-auto mb-6 text-brand dark:text-gold">
                <ScrollText size={40} />
              </div>
              <h3 className="text-xl font-bold text-brand dark:text-white mb-4">تأكيد إرسال سند لأمر</h3>
              <p className="text-muted mb-8">سيتم إصدار سند لأمر إلكتروني للعميل بقيمة الأتعاب المحتسبة، وإرسال إشعار له للتوقيع.</p>
              <div className="flex items-center gap-4">
                <Button onClick={handleConfirmSendPromissory} className="flex-1 bg-brand text-gold py-4 rounded-2xl font-bold shadow-lg shadow-brand/20">
                  إصدار السند
                </Button>
                <Button onClick={() => setIsConfirmingSendPromissory(false)} variant="outline" className="flex-1 py-4 rounded-2xl font-bold border-gray-200">
                  إلغاء
                </Button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {statPopup && (
          <div className="fixed inset-0 z-[200] flex items-center justify-center p-4" onClick={() => setStatPopup(null)}>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-black/40"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9 }}
              onClick={(e) => e.stopPropagation()}
              className="relative z-10 bg-white dark:bg-[#12031a] rounded-2xl border border-gold/20 shadow-2xl w-full max-w-md max-h-[70vh] flex flex-col overflow-hidden"
              dir="rtl"
            >
              <div className="p-4 border-b border-gold/10 flex items-center justify-between bg-brand text-white rounded-t-2xl">
                <h3 className="text-sm font-bold">{statPopup.label} ({statPopup.items.length})</h3>
                <button onClick={() => setStatPopup(null)} className="w-7 h-7 rounded-lg bg-white/10 flex items-center justify-center hover:bg-white/20"><X size={14} /></button>
              </div>
              <div className="flex-1 overflow-y-auto p-3 space-y-2">
                {statPopup.items.length === 0 ? (
                  <div className="text-center text-muted text-sm py-8">لا توجد عناصر</div>
                ) : (
                  statPopup.items.map((item, i) => (
                    <div key={i} className="flex items-center justify-between p-3 rounded-xl bg-gray-50 dark:bg-white/5 border border-gray-100 dark:border-white/10">
                      <div className="flex items-center gap-2">
                        <div className="w-7 h-7 rounded-full bg-brand text-gold flex items-center justify-center font-bold text-[10px]">
                          {(item.name || '؟')[0]}
                        </div>
                        <div>
                          <div className="text-xs font-bold text-brand dark:text-white">{item.name}</div>
                          {item.type && <div className="text-[9px] text-muted">{item.type === 'waive_request' ? 'إعفاء' : item.type === 'rescheduling_request' ? 'جدولة' : item.type}</div>}
                        </div>
                      </div>
                      <div className="text-[9px] text-muted">{new Date(item.date || '').toLocaleDateString('ar-SA')}</div>
                    </div>
                  ))
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Success Message Toast */}
      <AnimatePresence>
        {showSuccessMessage && (
          <motion.div 
            initial={{ opacity: 0, y: 50 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 50 }}
            className="fixed bottom-10 left-1/2 -translate-x-1/2 z-[210] bg-emerald-500 text-white px-8 py-4 rounded-2xl shadow-2xl flex items-center gap-3 font-bold"
          >
            <CheckCircle size={24} />
            تم ارسال العقد للعميل بنجاح
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );

  // Render Mobile View if on Mobile viewport
  if (isMobile) {
    return (
      <div className="fixed inset-0 z-[100] bg-[#F5F4FA] dark:bg-[#06010a] flex flex-col font-['Tajawal'] overflow-hidden" dir="rtl">
        <ChatPage 
          isOpen={isChatOpen} 
          onClose={() => { setIsChatOpen(false); setChatTargetUser(null); }} 
          targetUserId={chatTargetUser?.id} 
          targetUserName={chatTargetUser?.name} 
        />
        {renderMobileShell()}
        
        {/* Render modal sheets for sub-pages on mobile if user opens a non-inline tab like waive_rescheduling_management */}
        <AnimatePresence>
          {!MOBILE_INLINE_TABS.has(activeTab) && (
            <div className="fixed inset-0 z-[110] flex flex-col bg-[#F5F4FA] dark:bg-[#06010a]">
              <div className="p-3 border-b border-gold/10 flex items-center justify-between bg-brand text-white shrink-0">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-lg bg-white/10 flex items-center justify-center text-gold border border-white/10">
                    {getTabIcon(activeTab)}
                  </div>
                  <h2 className="text-sm font-bold">{getTabTitle(activeTab)}</h2>
                </div>
                <button 
                  onClick={() => setActiveTab('home')} 
                  className="px-2.5 py-1 rounded-lg bg-white/10 text-white text-xs font-bold hover:bg-white/20 transition-all flex items-center gap-1"
                >
                  <X size={14} />
                  <span>رجوع</span>
                </button>
              </div>
              <div className="flex-1 overflow-y-auto p-2 sm:p-4 custom-scrollbar">
                {activeTab === 'all_requests' && renderRequests('all')}
                {activeTab === 'service_requests' && renderRequests('service_request')}
                {activeTab === 'waive_requests' && renderRequests('waive_request')}
                {activeTab === 'rescheduling_requests' && renderRequests(['rescheduling_request', 'scheduling_request'])}
                {activeTab === 'waive_rescheduling_management' && (
                  <WaiveAndReschedulingManagement
                    submissions={submissions}
                    onRefresh={fetchAllData}
                    onSendContract={sendContract}
                    onSendInvoice={sendInvoice}
                    onSendPromissory={sendPromissory}
                    onOpenUserProfile={handleOpenUserProfile}
                  />
                )}
                {activeTab === 'contracts' && renderContracts()}
                {activeTab === 'invoices' && renderInvoices()}
                {activeTab === 'reviews' && <AdminReviewSection />}
                {activeTab === 'employees' && renderEmployees()}
                {activeTab === 'permissions' && renderPermissions()}
                {activeTab === 'stats' && renderStats()}
                {activeTab === 'notifications' && renderNotifications()}
                {activeTab === 'audit_log' && renderAuditLog()}
                {activeTab === 'settings' && renderSettings()}
                {activeTab === 'promissory_notes' && renderPromissoryNotes()}
                {activeTab === 'payments' && <AdminPaymentRequests />}
{activeTab === 'guest_waivers' && <GuestWaiverRequests />}
                {activeTab === 'document_request' && renderDocumentRequest()}
                {activeTab === 'open_request' && <OpenRequestBuilder clients={users} onCreated={fetchAllData} />}
              </div>
            </div>
          )}
        </AnimatePresence>

        {selectedUser && renderClientFile(selectedUser)}
        {renderOverlays()}
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-[100] bg-[#F5F4FA] dark:bg-[#06010a] flex flex-col font-['Tajawal'] overflow-hidden" dir="rtl">
      {/* Chat */}
      <ChatPage 
        isOpen={isChatOpen} 
        onClose={() => { setIsChatOpen(false); setChatTargetUser(null); }} 
        targetUserId={chatTargetUser?.id} 
        targetUserName={chatTargetUser?.name} 
      />
      {/* Header */}
      <header className="bg-brand text-white px-4 py-3 sm:px-6 sm:py-3.5 flex items-center justify-between sticky top-0 z-[102] shadow-xl border-b border-gold/20 print-hidden">
        <div className="flex items-center gap-3 md:gap-4">
          <button 
            onClick={() => setIsSidebarOpen(!isSidebarOpen)}
            className="md:hidden w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center text-gold border border-white/10 transition-colors"
          >
            {isSidebarOpen ? <X size={18} /> : <Menu size={18} />}
          </button>
          <div className="w-10 h-10 md:w-11 md:h-11 rounded-xl bg-white/10 backdrop-blur-md border border-white/20 flex items-center justify-center text-gold shadow-lg shrink-0">
            <LayoutDashboard size={22} />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-base md:text-lg font-black tracking-tight">لوحة تحكم الإدارة</h1>
              <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-gold/20 text-gold border border-gold/30">
                النظام المركزي
              </span>
            </div>
            <p className="hidden md:block text-[11px] text-white/70 font-medium mt-0.5">
              إدارة العملاء، الطلبات، العقود، الفواتير والسندات التنفيذية
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 sm:gap-2.5">
          <button 
            onClick={() => setIsChatOpen(true)}
            className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center transition-all text-gold border border-white/10 relative active:scale-95"
            title="المحادثات الفورية"
          >
            <MessageCircle size={18} />
            {unreadChatCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] rounded-full bg-red-500 text-white text-[10px] font-bold flex items-center justify-center px-1">
                {unreadChatCount > 99 ? '99+' : unreadChatCount}
              </span>
            )}
          </button>
          <button 
            onClick={fetchAllData}
            className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center transition-all text-gold border border-white/10 active:scale-95"
            title="تحديث البيانات"
          >
            <RefreshCw size={18} className={isLoading ? 'animate-spin' : ''} />
          </button>
          <div className="h-6 w-px bg-white/15 mx-0.5" />
          <button 
            onClick={logout}
            className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-white/10 hover:bg-rose-500/30 hover:border-rose-500/40 flex items-center justify-center transition-all text-white border border-white/10 active:scale-95"
            title="تسجيل خروج"
          >
            <LogOut size={18} />
          </button>
          <button 
            onClick={onClose} 
            className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-white/10 hover:bg-rose-500/30 hover:border-rose-500/40 flex items-center justify-center transition-all text-white border border-white/10 active:scale-95"
            title="إغلاق اللوحة"
          >
            <X size={20} />
          </button>
        </div>
      </header>

      <div className="flex-1 flex flex-col md:flex-row overflow-hidden relative">
        {/* Sidebar Overlay */}
        <AnimatePresence>
          {isSidebarOpen && (
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsSidebarOpen(false)}
              className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[100] md:hidden print-hidden"
            />
          )}
        </AnimatePresence>

        {/* Sidebar Navigation */}
        <aside className={`
          fixed md:relative inset-y-0 right-0 z-[101] w-72 bg-white dark:bg-[#12031a] border-l border-gold/10 p-3 flex flex-col gap-1 overflow-y-auto custom-scrollbar transition-transform duration-300 ease-in-out print-hidden
          ${isSidebarOpen ? 'translate-x-0' : 'translate-x-full md:translate-x-0'}
          md:flex
        `}>
          <NavButton active={activeTab === 'home'} onClick={() => { setActiveTab('home'); setIsSidebarOpen(false); }} icon={<LayoutDashboard size={18} />} label="الرئيسية" />
          <NavButton active={activeTab === 'clients'} onClick={() => { setActiveTab('clients'); setIsSidebarOpen(false); }} icon={<Users size={18} />} label="العملاء" badge={users.length || undefined} />
          <NavButton active={activeTab === 'all_requests'} onClick={() => { setActiveTab('all_requests'); setIsSidebarOpen(false); }} icon={<FolderOpen size={18} />} label="الطلبات" badge={submissions.length || undefined} />
          <NavButton active={activeTab === 'service_requests'} onClick={() => { setActiveTab('service_requests'); setIsSidebarOpen(false); }} icon={<Briefcase size={18} />} label="طلبات الخدمات" badge={submissions.filter(s => s.type === 'service_request').length || undefined} />
          <NavButton active={activeTab === 'waive_requests'} onClick={() => { setActiveTab('waive_requests'); setIsSidebarOpen(false); }} icon={<FileText size={18} />} label="طلبات الإعفاء" badge={submissions.filter(s => s.type === 'waive_request').length || undefined} />
          <NavButton active={activeTab === 'rescheduling_requests'} onClick={() => { setActiveTab('rescheduling_requests'); setIsSidebarOpen(false); }} icon={<RefreshCw size={18} />} label="طلبات الجدولة" badge={submissions.filter(s => s.type === 'rescheduling_request' || s.type === 'scheduling_request').length || undefined} />
          <NavButton 
            active={activeTab === 'waive_rescheduling_management'} 
            onClick={() => { setActiveTab('waive_rescheduling_management'); setIsSidebarOpen(false); }} 
            icon={<FileSpreadsheet size={18} className="text-gold" />} 
            label="إدارة ومعالجة طلبات الإعفاء والجدولة" 
            badge={submissions.filter(s => ['waive_request', 'rescheduling_request', 'scheduling_request', 'seized_amounts_request'].includes(s.type) && s.status === 'pending').length || undefined}
          />
          <NavButton active={activeTab === 'contracts'} onClick={() => { setActiveTab('contracts'); setIsSidebarOpen(false); }} icon={<PenTool size={18} />} label="العقود" badge={contracts.length || undefined} />
          <NavButton active={activeTab === 'invoices'} onClick={() => { setActiveTab('invoices'); setIsSidebarOpen(false); }} icon={<CreditCard size={18} />} label="الفواتير" badge={adminInvoices.length || undefined} />
          <NavButton active={activeTab === 'reviews'} onClick={() => { setActiveTab('reviews'); setIsSidebarOpen(false); }} icon={<Star size={18} />} label="التقييمات" />
          <NavButton active={activeTab === 'employees'} onClick={() => { setActiveTab('employees'); setIsSidebarOpen(false); }} icon={<UserCheck size={18} />} label="الموظفون" badge={employees.length || undefined} />
          <NavButton active={activeTab === 'permissions'} onClick={() => { setActiveTab('permissions'); setIsSidebarOpen(false); }} icon={<ShieldCheck size={18} />} label="الصلاحيات" />
          <NavButton active={activeTab === 'stats'} onClick={() => { setActiveTab('stats'); setIsSidebarOpen(false); }} icon={<TrendingUp size={18} />} label="التقارير والإحصائيات" />
          <NavButton active={activeTab === 'notifications'} onClick={() => { setActiveTab('notifications'); setIsSidebarOpen(false); }} icon={<Bell size={18} />} label="الإشعارات" badge={adminUnread || undefined} />
          <NavButton active={activeTab === 'audit_log'} onClick={() => { setActiveTab('audit_log'); setIsSidebarOpen(false); }} icon={<History size={18} />} label="سجل العمليات" />
          <NavButton active={activeTab === 'settings'} onClick={() => { setActiveTab('settings'); setIsSidebarOpen(false); }} icon={<Settings size={18} />} label="الإعدادات" />
        </aside>

        {/* Main Content Area */}
        <main className="flex-1 overflow-y-auto p-2 sm:p-3 md:p-6 custom-scrollbar bg-[#F5F4FA] dark:bg-[#06010a] print:p-0">
          <div className="w-full space-y-6 sm:space-y-8">
            {isLoading ? (
              <div className="flex flex-col items-center justify-center h-96 gap-4">
                <div className="w-12 h-12 border-4 border-gold/30 border-t-gold rounded-full animate-spin"></div>
                <p className="text-sm text-muted animate-pulse">جاري تحميل البيانات...</p>
              </div>
            ) : (
              renderHome()
            )}
          </div>
        </main>

        {/* Section Modal */}
        <AnimatePresence>
          {activeTab !== 'home' && (
            <div className="fixed inset-0 z-[105] flex items-start sm:items-center justify-center p-0 sm:p-4">
              <motion.div 
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="absolute inset-0 bg-brand/40 backdrop-blur-md" 
                onClick={() => setActiveTab('home')} 
              />
              <motion.div 
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.95 }}
                className={`relative w-full ${activeTab === 'waive_rescheduling_management' ? 'sm:w-[98%] max-w-[1600px] h-[96vh]' : 'sm:w-[95%] max-w-7xl h-screen sm:h-auto sm:max-h-[92vh]'} bg-[#F5F4FA] dark:bg-[#06010a] rounded-none sm:rounded-[32px] shadow-2xl overflow-hidden flex flex-col`}
              >
                {/* Modal Header - Fixed/Sticky */}
                <div className="sticky top-0 z-10 p-2 sm:p-3 md:p-5 border-b border-gold/10 flex items-center justify-between bg-brand text-white shrink-0">
                  <div className="flex items-center gap-2 sm:gap-4">
                    <div className="w-7 h-7 sm:w-10 sm:h-10 rounded-lg bg-white/10 flex items-center justify-center text-gold border border-white/10">
                      {getTabIcon(activeTab)}
                    </div>
                    <h2 className="text-xs sm:text-sm md:text-lg font-bold">{getTabTitle(activeTab)}</h2>
                  </div>
                  <div className="flex items-center gap-2">
                    <button onClick={() => setActiveTab('home')} className="flex items-center gap-1 px-2 py-1 sm:px-3 sm:py-1.5 rounded-md sm:rounded-lg bg-white/10 text-white text-[9px] sm:text-[10px] md:text-xs font-bold hover:bg-white/20 transition-all border border-white/10">
                      <X size={14} />
                      <span className="hidden sm:inline">العودة للوحة التحكم</span>
                      <span className="sm:hidden">رجوع</span>
                    </button>
                  </div>
                </div>
                
                {/* Modal Body */}
                <div className={`flex-1 overflow-y-auto ${activeTab === 'waive_rescheduling_management' ? 'p-1 sm:p-3' : 'p-2 sm:p-6'} custom-scrollbar`}>
                  {activeTab === 'clients' && renderClients()}
                  {activeTab === 'all_requests' && renderRequests('all')}
                  {activeTab === 'service_requests' && renderRequests('service_request')}
                  {activeTab === 'waive_requests' && renderRequests('waive_request')}
                  {activeTab === 'rescheduling_requests' && renderRequests(['rescheduling_request', 'scheduling_request'])}
                  {activeTab === 'waive_rescheduling_management' && (
                    <WaiveAndReschedulingManagement
                      submissions={submissions}
                      onRefresh={fetchAllData}
                      onSendContract={sendContract}
                      onSendInvoice={sendInvoice}
                      onSendPromissory={sendPromissory}
                      onOpenUserProfile={handleOpenUserProfile}
                    />
                  )}
                  {activeTab === 'contracts' && renderContracts()}
                  {activeTab === 'invoices' && renderInvoices()}
                  {activeTab === 'reviews' && <AdminReviewSection />}
                  {activeTab === 'employees' && renderEmployees()}
                  {activeTab === 'permissions' && renderPermissions()}
                  {activeTab === 'stats' && renderStats()}
                  {activeTab === 'notifications' && renderNotifications()}
                  {activeTab === 'audit_log' && renderAuditLog()}
                  {activeTab === 'settings' && renderSettings()}
                  {activeTab === 'promissory_notes' && renderPromissoryNotes()}
                  {activeTab === 'payments' && <AdminPaymentRequests />}
{activeTab === 'guest_waivers' && <GuestWaiverRequests />}
                  {activeTab === 'document_request' && renderDocumentRequest()}
                  {activeTab === 'open_request' && (
                    <OpenRequestBuilder
                      clients={clientsWithActivity}
                      adminId={authUser?.id ? String(authUser.id) : undefined}
                      onCreated={fetchAllData}
                    />
                  )}
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>
      </div>

      {selectedUser && renderClientFile(selectedUser)}
      {renderOverlays()}
    </div>
  );
};

// Helper Components
const MenuCard = ({ icon, label, description, onClick, color, badge }: { icon: React.ReactNode, label: string, description: string, onClick: () => void, color: string, badge?: number }) => (
  <button 
    onClick={onClick}
    className="relative p-2 sm:p-2.5 md:p-3.5 bg-white dark:bg-[#12031a] rounded-[10px] sm:rounded-[14px] md:rounded-[20px] border border-gold/10 hover:border-gold/40 hover:shadow-2xl transition-all group text-right flex flex-col items-start gap-1.5 overflow-hidden"
  >
    <div className={`absolute top-0 right-0 w-1 h-full bg-${color}-500 opacity-0 group-hover:opacity-100 transition-all`}></div>
    <div className={`w-6 h-6 sm:w-8 sm:h-8 md:w-10 md:h-10 rounded-md sm:rounded-lg bg-gray-50 dark:bg-white/5 flex items-center justify-center shadow-sm group-hover:scale-110 transition-transform`}>
      {icon}
    </div>
    <div>
      <h3 className="text-[10px] sm:text-xs md:text-sm font-bold text-brand dark:text-white group-hover:text-gold transition-colors flex items-center gap-1">
        {label}
        {badge ? (
          <span className="bg-rose-500 text-white text-[8px] sm:text-[9px] font-bold px-1.5 py-0.5 rounded-full">{badge}</span>
        ) : null}
      </h3>
      <p className="text-[7px] sm:text-[8px] md:text-[10px] text-muted mt-0.5 leading-relaxed">{description}</p>
    </div>
    <div className="mt-0.5 sm:mt-1 md:mt-1.5 flex items-center gap-1 text-gold font-bold text-[7px] sm:text-[8px] md:text-[9px] opacity-0 group-hover:opacity-100 transition-all translate-x-4 group-hover:translate-x-0">
      فتح القسم
      <ChevronLeft size={8} />
    </div>
  </button>
);

const StatCard = ({ icon, label, value, color, onClick }: { icon: React.ReactNode, label: string, value: number | string, color: string, onClick?: () => void }) => {
  const colorMap: Record<string, { border: string; bg: string; text: string }> = {
    blue: { border: 'border-blue-500/20 hover:border-blue-500/40', bg: 'bg-blue-50 dark:bg-blue-950/30', text: 'text-blue-600 dark:text-blue-400' },
    indigo: { border: 'border-indigo-500/20 hover:border-indigo-500/40', bg: 'bg-indigo-50 dark:bg-indigo-950/30', text: 'text-indigo-600 dark:text-indigo-400' },
    emerald: { border: 'border-emerald-500/20 hover:border-emerald-500/40', bg: 'bg-emerald-50 dark:bg-emerald-950/30', text: 'text-emerald-600 dark:text-emerald-400' },
    amber: { border: 'border-amber-500/20 hover:border-amber-500/40', bg: 'bg-amber-50 dark:bg-amber-950/30', text: 'text-amber-600 dark:text-amber-400' },
    purple: { border: 'border-purple-500/20 hover:border-purple-500/40', bg: 'bg-purple-50 dark:bg-purple-950/30', text: 'text-purple-600 dark:text-purple-400' },
    rose: { border: 'border-rose-500/20 hover:border-rose-500/40', bg: 'bg-rose-50 dark:bg-rose-950/30', text: 'text-rose-600 dark:text-rose-400' },
    brand: { border: 'border-gold/20 hover:border-gold/40', bg: 'bg-gold/10 dark:bg-gold/5', text: 'text-gold' },
  };

  const scheme = colorMap[color] || colorMap.brand;

  return (
    <div 
      className={`p-3.5 sm:p-4 rounded-2xl border ${scheme.border} bg-white dark:bg-[#0c0314] hover:shadow-lg transition-all group overflow-hidden relative flex flex-col justify-between ${onClick ? 'cursor-pointer active:scale-[0.98]' : ''}`} 
      onClick={onClick}
    >
      <div className="flex items-center justify-between gap-2 mb-2">
        <span className="text-[11px] font-bold text-gray-500 dark:text-gray-400 truncate">{label}</span>
        <div className={`w-8 h-8 rounded-xl ${scheme.bg} flex items-center justify-center shadow-xs shrink-0 group-hover:scale-105 transition-transform`}>
          {icon}
        </div>
      </div>
      <div className="text-xl sm:text-2xl font-black text-brand dark:text-white tracking-tight tabular-nums">
        {typeof value === 'number' ? formatAmount(value) : value}
      </div>
    </div>
  );
};

const NavButton = ({ active, onClick, icon, label, badge }: { active: boolean, onClick: () => void, icon: React.ReactNode, label: string, badge?: number }) => (
  <button 
    onClick={onClick}
    className={`flex items-center justify-between w-full p-2.5 rounded-xl transition-all group ${
      active 
        ? 'bg-brand text-gold shadow-lg translate-x-[-4px]' 
        : 'text-muted hover:bg-gold/5 hover:text-brand dark:hover:text-gold'
    }`}
  >
    <div className="flex items-center gap-3">
      <div className={`transition-transform group-hover:scale-110 ${active ? 'text-gold' : 'text-muted group-hover:text-gold'}`}>
        {icon}
      </div>
      <span className="text-xs sm:text-sm font-bold">{label}</span>
    </div>
    {badge ? (
      <span className="bg-rose-500 text-white text-[10px] font-bold px-2 py-0.5 rounded-full shadow-sm">{badge}</span>
    ) : (
      <ChevronLeft size={14} className={`opacity-0 group-hover:opacity-100 transition-all ${active ? 'opacity-100' : ''}`} />
    )}
  </button>
);

const InfoItem = ({ icon, label, value, isLtr, isBold }: { icon: React.ReactNode, label: string, value: any, isLtr?: boolean, isBold?: boolean }) => (
  <div className="p-2 sm:p-3 md:p-4 rounded-lg sm:rounded-xl md:rounded-2xl bg-gray-50 dark:bg-white/5 border border-gray-100 dark:border-white/10 text-right">
    <div className="flex items-center gap-1 sm:gap-1.5 md:gap-2 mb-1 sm:mb-1.5 md:mb-2 text-muted justify-start">
      {icon}
      <span className="text-[7px] sm:text-[9px] md:text-[10px] font-bold uppercase tracking-wider">{label}</span>
    </div>
    <div className={`text-[10px] sm:text-xs text-right ${isBold ? 'font-bold text-brand dark:text-gold sm:text-sm' : 'text-brand dark:text-white'} ${isLtr ? 'font-mono' : ''}`} dir={isLtr ? 'ltr' : 'rtl'}>
      {value || '---'}
    </div>
  </div>
);

export default AdminDashboard;
