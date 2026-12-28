import { useEffect, useState } from "react";
import { Button, DatePicker, Form, Input, Modal, Select, message } from "antd";
import dayjs, { type Dayjs } from "dayjs";
import type { Driver } from "../../store/slices/driverSlice";
import { updateDriverProfile } from "../../store/slices/driverSlice";
import { useAppDispatch } from "../../store/hooks";
import { driverIdOf, errText, fullNameOf } from "./profileUtils";

interface Props {
  driver: Driver;
  open: boolean;
  onClose: () => void;
}

const EditDriverProfileModal = ({ driver, open, onClose }: Props) => {
  const dispatch = useAppDispatch();
  const [form] = Form.useForm();
  const [saving, setSaving] = useState(false);
  const displayId = driver.t2driver || driverIdOf(driver);

  useEffect(() => {
    if (!open) return;
    let firstName = driver.first_name || "";
    let lastName = driver.last_name || "";
    if (!firstName && !lastName && driver.full_name) {
      const names = driver.full_name.split(" ");
      firstName = names[0];
      lastName = names.slice(1).join(" ");
    }
    form.setFieldsValue({
      ...driver,
      first_name: firstName,
      last_name: lastName,
      date_of_birth: driver.dob || driver.date_of_birth ? dayjs(driver.dob || driver.date_of_birth) : null,
    });
  }, [open, driver, form]);

  const save = async (values: Record<string, unknown> & { first_name?: string; last_name?: string; date_of_birth?: Dayjs | null }) => {
    setSaving(true);
    try {
      const fullName = `${values.first_name || ""} ${values.last_name || ""}`.trim();
      await dispatch(
        updateDriverProfile({
          driver_id: driverIdOf(driver),
          data: {
            ...values,
            full_name: fullName,
            date_of_birth: values.date_of_birth ? values.date_of_birth.toISOString() : undefined,
          },
        }),
      ).unwrap();
      message.success("Profile updated successfully");
      onClose();
    } catch (err) {
      message.error(errText(err, "Failed to update profile"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onCancel={onClose}
      title={
        <div>
          <p className="m-0 text-[16px] font-semibold">Edit driver profile</p>
          <p className="m-0 text-[12px] font-normal text-gray-500">
            {fullNameOf(driver)}
            {displayId ? ` · ${displayId}` : ""}
          </p>
        </div>
      }
      width={680}
      centered
      destroyOnHidden
      className="vd-modal"
      footer={
        <div className="flex justify-end gap-2">
          <Button onClick={onClose}>Cancel</Button>
          <Button type="primary" onClick={() => form.submit()} loading={saving}>
            Save changes
          </Button>
        </div>
      }
    >
      <Form form={form} layout="vertical" onFinish={save} requiredMark={false}>
        <p className="m-0 mb-3 text-[12px] font-semibold text-gray-500 uppercase tracking-wide">Basic details</p>
        <div className="grid grid-cols-2 gap-x-4">
          <Form.Item name="first_name" label="First name">
            <Input placeholder="First name" />
          </Form.Item>
          <Form.Item name="last_name" label="Last name">
            <Input placeholder="Last name" />
          </Form.Item>
          <Form.Item name="email" label="Email">
            <Input placeholder="name@example.com" />
          </Form.Item>
          <Form.Item name="phone_number" label="Phone">
            <Input placeholder="+91 98765 43210" />
          </Form.Item>
          <Form.Item name="alternate_contact" label="Alternate phone">
            <Input placeholder="+91 98765 00000" />
          </Form.Item>
          <Form.Item name="date_of_birth" label="Date of birth">
            <DatePicker className="w-full" format="DD/MM/YYYY" />
          </Form.Item>
          <Form.Item name="gender" label="Gender">
            <Select
              placeholder="Select gender"
              options={[
                { value: "male", label: "Male" },
                { value: "female", label: "Female" },
                { value: "other", label: "Other" },
              ]}
            />
          </Form.Item>
          <Form.Item name="role" label="Membership">
            <Select
              placeholder="Select membership"
              options={[
                { value: "normal", label: "Normal" },
                { value: "premium", label: "Premium" },
                { value: "elite", label: "Elite" },
              ]}
            />
          </Form.Item>
        </div>

        <p className="m-0 mb-3 mt-1 text-[12px] font-semibold text-gray-500 uppercase tracking-wide">Address</p>
        <div className="grid grid-cols-2 gap-x-4">
          <Form.Item name={["address", "street"]} label="Street" className="col-span-2">
            <Input placeholder="Street address" />
          </Form.Item>
          <Form.Item name={["address", "city"]} label="City">
            <Input placeholder="City" />
          </Form.Item>
          <Form.Item name={["address", "state"]} label="State">
            <Input placeholder="State" />
          </Form.Item>
          <Form.Item name={["address", "pincode"]} label="PIN code">
            <Input placeholder="600001" />
          </Form.Item>
          <Form.Item name={["address", "country"]} label="Country">
            <Input placeholder="India" />
          </Form.Item>
        </div>
      </Form>
    </Modal>
  );
};

export default EditDriverProfileModal;
