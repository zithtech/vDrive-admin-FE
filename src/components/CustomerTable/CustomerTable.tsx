import {
  SearchOutlined,
  EyeOutlined,
  StopOutlined,
  ClockCircleOutlined,
  EllipsisOutlined,
  UserOutlined,
  CopyOutlined,
} from "@ant-design/icons";
import type { InputRef, TableColumnsType, TableColumnType } from "antd";
import {
  Button,
  Input,
  Space,
  Table,
  Tag,
  Dropdown,
  Avatar,
  Popover,
  Typography,
  Tooltip,
  // Pagination,
  // Divider,
  message,
} from "antd";
import type { FilterDropdownProps } from "antd/es/table/interface";
import Highlighter from "react-highlight-words";
const { Text } = Typography;
import { useMemo, useRef, useState } from "react";
import { format } from "date-fns-tz";
import { useGetHeight } from "../../utilities/customheightWidth";
import { useLocation } from "react-router-dom";
import { useEffect } from "react";
import type { Customer } from "../../pages/Customers";
import CustomerDetails from "../CustomerDetails/CustomerDetails";

import { useHasPermission } from "../../hooks/usePermission";

interface CustomerTableProps {
  data: Customer[];
  isSuperAdmin?: boolean;
  currentPage: number;
  pageSize: number;
  onPageChange: (page: number, size: number) => void;
}

type DataIndex = keyof Customer;

const CustomerTable = ({ data, isSuperAdmin = false, currentPage, pageSize, onPageChange }: CustomerTableProps) => {
  const canUpdateCustomer = useHasPermission("customers", "update");
  const contentRef = useRef<HTMLDivElement>(null);
  const tableHeight = useGetHeight(contentRef);
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [searchText, setSearchText] = useState("");
  const [searchedColumn, setSearchedColumn] = useState("");
  const searchInput = useRef<InputRef>(null);
  const location = useLocation();

  useEffect(() => {
    if (location.state?.openCustomerDrawer && data.length > 0) {
      const targetCustomerId = location.state.openCustomerDrawer;
      const foundCustomer = data.find(
        (c) => String(c.id || (c as any).customer_id || "") === String(targetCustomerId)
      );

      if (foundCustomer) {
        setSelectedCustomer(foundCustomer);
        setDrawerOpen(true);
      }
    }
  }, [location.state, data]);

  const openDrawer = (customer: Customer) => {
    setSelectedCustomer(customer);
    setDrawerOpen(true);
  };

  const handleSearch = (
    selectedKeys: string[],
    confirm: FilterDropdownProps["confirm"],
    dataIndex: DataIndex,
  ) => {
    confirm();
    setSearchText(selectedKeys[0]);
    setSearchedColumn(dataIndex as string);
  };

  const handleReset = (clearFilters: () => void, confirm: FilterDropdownProps["confirm"]) => {
    clearFilters();
    setSearchText("");
    confirm();
  };

  const getColumnSearchProps = (dataIndex: DataIndex): TableColumnType<Customer> => ({
    filterDropdown: ({ setSelectedKeys, selectedKeys, confirm, clearFilters }) => (
      <div style={{ padding: 8 }} onKeyDown={(e) => e.stopPropagation()}>
        <Input
          ref={searchInput}
          placeholder={`Search ${String(dataIndex)}`}
          value={selectedKeys[0]}
          onChange={(e) => setSelectedKeys(e.target.value ? [e.target.value] : [])}
          onPressEnter={() => handleSearch(selectedKeys as string[], confirm, dataIndex)}
          style={{ marginBottom: 8, display: "block" }}
        />
        <Space>
          <Button
            type="primary"
            onClick={() => handleSearch(selectedKeys as string[], confirm, dataIndex)}
            icon={<SearchOutlined />}
            size="small"
            style={{ width: 90 }}
          >
            Search
          </Button>
          <Button
            type="link"
            onClick={() => clearFilters && handleReset(clearFilters, confirm)}
            size="small"
            style={{ width: 90 }}
          >
            Reset
          </Button>
        </Space>
      </div>
    ),
    filterIcon: (filtered: boolean) => (
      <SearchOutlined style={{ color: filtered ? "#1677ff" : undefined }} />
    ),
    onFilter: (value, record) => {
      const cellValue = record[dataIndex];
      return cellValue
        ? cellValue
          .toString()
          .toLowerCase()
          .includes((value as string).toLowerCase())
        : false;
    },
    filterDropdownProps: {
      onOpenChange(open) {
        if (open) {
          setTimeout(() => searchInput.current?.select(), 100);
        }
      },
    },
    render: (text) =>
      searchedColumn === dataIndex ? (
        <Highlighter
          highlightStyle={{ backgroundColor: "#ffc069", padding: 0 }}
          searchWords={[searchText]}
          autoEscape
          textToHighlight={text ? text.toString() : ""}
        />
      ) : (
        text
      ),
  });

  const columns: TableColumnsType<Customer> = useMemo(
    () => [
      {
        title: "Rider",
        dataIndex: "full_name",
        key: "customer",
        width: 200,
        sorter: (a: Customer, b: Customer) => a.full_name.localeCompare(b.full_name),
        ...getColumnSearchProps("full_name"),
        render: (_, record) => (
          <div className="customer-avatar-wrapper">
            <Avatar
              icon={<UserOutlined />}
              size={32}
              className="customer-avatar"
            >
              {record.full_name?.charAt(0)}
            </Avatar>
            <div className="customer-name-wrapper">
              <Text className="customer-name-text">
                {record.full_name}
              </Text>
              <div className="customer-id-wrapper group/copy">
                <Text className="customer-id-text">
                  {record.user_code || "VDU-NEW"}
                </Text>
                <Tooltip title="Copy ID">
                  <CopyOutlined
                    className="customer-copy-icon"
                    onClick={(e) => {
                      e.stopPropagation();
                      navigator.clipboard.writeText(record.user_code || "");
                      message.success({
                        content: "Rider ID copied",
                        className: "premium-message",
                        icon: <CopyOutlined className="text-indigo-500" />,
                      });
                    }}
                  />
                </Tooltip>
              </div>
            </div>
          </div>
        ),
      },
      {
        title: "Contact",
        key: "contact",
        width: 160,
        render: (_, record) => (
          <div className="customer-contact-wrapper">
            <Text className="customer-phone-text">
              {record.phone_number}
            </Text>
            <div className="customer-contact-separator" />
            <Text className="customer-email-text">
              {record.email}
            </Text>
          </div>
        ),
      },
      {
        title: "Emergency Contacts",
        key: "emergency_contacts",
        width: 180,
        render: (_, record) => {
          const contacts = record.emergency_contacts || [];
          if (contacts.length === 0) {
            return (
              <span className="customer-no-contacts">
                No contacts registered
              </span>
            );
          }

          const firstContact = contacts[0];
          const othersCount = contacts.length - 1;

          const popoverContent = (
            <div className="customer-popover-wrapper">
              {contacts.map((contact, index) => (
                <div
                  key={index}
                  className="customer-popover-item"
                >
                  <span className="customer-popover-name">
                    {contact.name}
                  </span>
                  <span className="customer-popover-phone">
                    {contact.phone}
                  </span>
                </div>
              ))}
            </div>
          );

          return (
            <div className="customer-emergency-wrapper">
              <div className="customer-emergency-info">
                <span className="customer-emergency-name">
                  {firstContact.name}
                </span>
                <span className="customer-emergency-phone">
                  {firstContact.phone}
                </span>
              </div>
              {othersCount > 0 && (
                <Popover
                  content={popoverContent}
                  title={<span className="customer-popover-title-text">Emergency Contacts</span>}
                  trigger="click"
                  placement="topRight"
                >
                  <Tag className="customer-emergency-tag">
                    +{othersCount}
                  </Tag>
                </Popover>
              )}
            </div>
          );
        },
      },
      {
        title: "Status",
        dataIndex: "status",
        width: 120,
        key: "status",
        sorter: (a: Customer, b: Customer) => a.status.localeCompare(b.status),
        render: (status: string) => {
          let colorClass = "text-emerald-600 bg-emerald-50 border-emerald-200 dark:text-emerald-400 dark:bg-emerald-500/10 dark:border-emerald-500/20"; // active
          if (status === "inactive")
            colorClass = "text-amber-600 bg-amber-50 border-amber-200 dark:text-amber-400 dark:bg-amber-500/10 dark:border-amber-500/20";
          if (status === "suspended" || status === "blocked")
            colorClass = "text-rose-600 bg-rose-50 border-rose-200 dark:text-rose-400 dark:bg-rose-500/10 dark:border-rose-500/20";

          return (
            <Tag
              className={`customer-status-tag border ${colorClass}`}
            >
              {status}
            </Tag>
          );
        },
      },
      {
        title: "Updated At",
        dataIndex: "updated_at",
        width: 180,
        key: "updated_at",
        render: (text: string) => (
          <div className="customer-updated-wrapper">
            <Text className="customer-updated-date">
              {text ? format(new Date(text), "MMM dd, yyyy") : "-"}
            </Text>
            <div className="customer-contact-separator" />
            <Text className="customer-updated-time">
              {text ? format(new Date(text), "hh:mm a") : "-"}
            </Text>
          </div>
        ),
        sorter: (a: Customer, b: Customer) => {
          const timeA = a.updated_at ? new Date(a.updated_at).getTime() : 0;
          const timeB = b.updated_at ? new Date(b.updated_at).getTime() : 0;
          return timeA - timeB;
        },
      },
      {
        title: "Action",
        key: "action",
        fixed: "right",
        width: 80,
        render: (_, record) => {
          const menuItems = [
            {
              key: "view",
              icon: <EyeOutlined className="customer-menu-icon" size={12} />,
              label: <span className="customer-menu-label">View Details</span>,
            },
            ...(canUpdateCustomer
              ? [
                {
                  key: "block",
                  icon: <StopOutlined />,
                  label: <span className="customer-menu-label-bold">Block Customer</span>,
                  danger: true,
                },
                {
                  key: "suspend",
                  icon: <ClockCircleOutlined className="customer-menu-icon-suspend" />,
                  label: <span className="customer-menu-label-suspend">Suspend Customer</span>,
                },
              ]
              : []),
          ];
          return (
            <Space className="customer-action">
              <Tooltip title="View Details">
                <Button
                  type="text"
                  className="customer-action-view"
                  icon={<EyeOutlined />}
                  onClick={() => openDrawer(record)}
                />
              </Tooltip>
              <Dropdown menu={{ items: menuItems }} trigger={["click"]} placement="bottomRight">
                <Button
                  type="text"
                  className="customer-action-ellipsis"
                  icon={<EllipsisOutlined />}
                />
              </Dropdown>
            </Space>
          );
        },
      },
    ],
    [searchText, searchedColumn],
  );

  return (
    <>
      <style>
        {`
          .customer-avatar-wrapper { display: flex; align-items: center; gap: 0.625rem; }
          .customer-avatar { flex-shrink: 0; background: #eff6ff; color: #1d4ed8; font-weight: 600; }
          .dark .customer-avatar { background: rgba(59, 130, 246, 0.15); color: #93c5fd; }
          .customer-name-wrapper { display: flex; flex-direction: column; justify-content: center; gap: 0.125rem; min-width: 0; }
          .customer-name-text { font-weight: 600; color: #111827; font-size: 13px; line-height: 1.2; }
          .dark .customer-name-text { color: #f9fafb; }
          .customer-id-wrapper { display: flex; align-items: center; gap: 0.375rem; }
          .customer-id-text { font-size: 12px; font-family: ui-monospace, monospace; line-height: 1.2; color: #6b7280; }
          .dark .customer-id-text { color: #9ca3af; }
          .customer-copy-icon { font-size: 11px; color: #9ca3af; opacity: 0; transition: opacity .15s; cursor: pointer; }
          .group\/copy:hover .customer-copy-icon { opacity: 1; }
          .customer-contact-wrapper, .customer-updated-wrapper { display: flex; flex-direction: column; gap: 0.125rem; min-width: 0; }
          .customer-phone-text { font-size: 13px; color: #1f2937; font-variant-numeric: tabular-nums; }
          .dark .customer-phone-text { color: #e5e7eb; }
          .customer-contact-separator { display: none; }
          .customer-email-text { font-size: 12px; color: #9ca3af; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
          .customer-no-contacts { color: #9ca3af; font-size: 12px; }
          .customer-popover-wrapper { display: flex; flex-direction: column; gap: 0.625rem; padding: 0.25rem; }
          .customer-popover-item { display: flex; flex-direction: column; border-bottom: 1px solid #f3f4f6; padding-bottom: 0.5rem; }
          .customer-popover-item:last-child { border-bottom: 0; padding-bottom: 0; }
          .dark .customer-popover-item { border-color: #1f2937; }
          .customer-popover-name { font-weight: 600; font-size: 13px; color: #1f2937; }
          .dark .customer-popover-name { color: #e5e7eb; }
          .customer-popover-phone { font-size: 12px; color: #6b7280; }
          .customer-emergency-wrapper { display: flex; align-items: center; gap: 0.5rem; }
          .customer-emergency-info { display: flex; flex-direction: column; min-width: 0; }
          .customer-emergency-name { font-size: 13px; font-weight: 500; color: #1f2937; line-height: 1.25; }
          .dark .customer-emergency-name { color: #e5e7eb; }
          .customer-emergency-phone { font-size: 12px; color: #9ca3af; }
          .customer-emergency-tag { cursor: pointer; font-size: 11px; font-weight: 600; margin: 0; border: none; border-radius: 9999px; padding: 0 0.5rem; background-color: #eff6ff; color: #2563eb; }
          .dark .customer-emergency-tag { background-color: rgba(59, 130, 246, 0.15); color: #93c5fd; }
          .customer-status-tag { margin: 0; border-radius: 9999px; padding: 1px 8px; font-weight: 600; font-size: 11px; text-transform: capitalize; }
          .customer-updated-date { font-size: 13px; color: #1f2937; }
          .dark .customer-updated-date { color: #e5e7eb; }
          .customer-updated-time { font-size: 12px; color: #9ca3af; }
          .customer-action-view { color: #6b7280; }
          .customer-action-view:hover { color: #2563eb; }
          .dark .customer-action-view:hover { color: #93c5fd; }
          .customer-action-ellipsis { color: #9ca3af; font-size: 16px; }
          .customer-action-ellipsis:hover { color: #374151; }
          .dark .customer-action-ellipsis:hover { color: #f3f4f6; }
          .customer-menu-icon { color: #9ca3af; }
          .customer-menu-label-bold { font-weight: 500; }
          .customer-menu-icon-suspend { color: #d97706; }
          .customer-menu-label-suspend { color: #d97706; }
          .customer-popover-title-text { font-weight: 600; }
        `}
      </style>
      <div
        ref={contentRef}
        className="h-full w-full flex flex-col"
      >
        <Table
          key={tableHeight}
          columns={columns}
          dataSource={data}
          rowKey="id"
          pagination={{
            current: currentPage,
            pageSize: pageSize,
            total: data.length,
            position: ["none"],
            onChange: onPageChange,
          }}
          showSorterTooltip={false}
          tableLayout="fixed"
          scroll={{ y: tableHeight ? Math.max(0, Math.floor(tableHeight)) : undefined, x: 1200 }}
          sticky={true}
          className="vd-table"
          onRow={(record) => ({
            onClick: (event) => {
              const isActionClick = (event.target as HTMLElement).closest(".customer-action");
              if (!isActionClick) {
                openDrawer(record);
              }
            },
          })}
        />
      </div>
      {selectedCustomer && (
        <CustomerDetails
          customer={selectedCustomer}
          open={drawerOpen}
          onClose={() => setDrawerOpen(false)}
          isSuperAdmin={isSuperAdmin}
        />
      )}
    </>
  );
};

export default CustomerTable;
