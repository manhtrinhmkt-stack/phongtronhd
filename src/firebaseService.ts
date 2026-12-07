import { db } from './firebase';
import { Room, Tenant, Contract, UtilityReading, Service, Invoice, Expense, AppSettings, SyncOptions, StayRecord } from './types';
import { toastBus } from './utils/toastBus';
import { collection, addDoc, updateDoc, deleteDoc, doc, onSnapshot, query, orderBy, getDoc, getDocs, setDoc, writeBatch } from 'firebase/firestore';

// Generic handle error function as per guidelines
const handleFirestoreError = (error: any, operation: string, path: string) => {
  console.error(`Firestore Error [${operation}] on [${path}]:`, error);
  throw error;
};

export const firebaseService = {
  // Rooms
  subscribeRooms: (callback: (rooms: Room[]) => void) => {
    return onSnapshot(collection(db, 'rooms'), (snapshot) => {
      const rooms = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Room));
      callback(rooms);
    }, (err) => handleFirestoreError(err, 'subscribe', 'rooms'));
  },
  addRoom: async (room: Omit<Room, 'id'>) => {
    try {
      const ref = await addDoc(collection(db, 'rooms'), room);
      toastBus.show('Đã thêm phòng mới thành công!');
      return ref;
    } catch (err) { handleFirestoreError(err, 'add', 'rooms'); }
  },
  updateRoom: async (id: string, room: Partial<Room>) => {
    try {
      await updateDoc(doc(db, 'rooms', id), room);
      toastBus.show('Đã cập nhật thông tin phòng!');
    } catch (err) { handleFirestoreError(err, 'update', `rooms/${id}`); }
  },
  deleteRoom: async (id: string) => {
    try {
      await deleteDoc(doc(db, 'rooms', id));
      toastBus.show('Đã xóa phòng!');
    } catch (err) { handleFirestoreError(err, 'delete', `rooms/${id}`); }
  },

  // Tenants
  subscribeTenants: (callback: (tenants: Tenant[]) => void) => {
    return onSnapshot(collection(db, 'tenants'), (snapshot) => {
      const tenants = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Tenant));
      callback(tenants);
    }, (err) => handleFirestoreError(err, 'subscribe', 'tenants'));
  },
  addTenant: async (tenant: Omit<Tenant, 'id'>) => {
    try {
      const ref = await addDoc(collection(db, 'tenants'), tenant);
      toastBus.show('Đã thêm khách thuê!');
      return ref;
    } catch (err) { handleFirestoreError(err, 'add', 'tenants'); }
  },
  updateTenant: async (id: string, tenant: Partial<Tenant>) => {
    try {
      await updateDoc(doc(db, 'tenants', id), tenant);
      toastBus.show('Đã cập nhật khách thuê!');
    } catch (err) { handleFirestoreError(err, 'update', `tenants/${id}`); }
  },
  deleteTenant: async (id: string) => {
    try {
      await deleteDoc(doc(db, 'tenants', id));
      toastBus.show('Đã xóa khách thuê!');
    } catch (err) { handleFirestoreError(err, 'delete', `tenants/${id}`); }
  },

  // Contracts
  subscribeContracts: (callback: (contracts: Contract[]) => void) => {
    return onSnapshot(collection(db, 'contracts'), (snapshot) => {
      const contracts = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Contract));
      callback(contracts);
    }, (err) => handleFirestoreError(err, 'subscribe', 'contracts'));
  },
  addContract: async (contract: Omit<Contract, 'id'>) => {
    try {
      const docRef = await addDoc(collection(db, 'contracts'), contract);
      await updateDoc(doc(db, 'rooms', contract.roomId), {
        status: 'Rented',
        currentTenantId: contract.tenantId,
        currentContractId: docRef.id
      });
      toastBus.show('Đã thêm hợp đồng thuê!');
      return docRef;
    } catch (err) { handleFirestoreError(err, 'add', 'contracts'); }
  },
  updateContract: async (id: string, contract: Partial<Contract>, previousRoomId?: string) => {
    try {
      await updateDoc(doc(db, 'contracts', id), contract);
      if (contract.roomId && previousRoomId && contract.roomId !== previousRoomId) {
        await updateDoc(doc(db, 'rooms', previousRoomId), {
          status: 'Empty',
          currentTenantId: null,
          currentContractId: null
        });
        await updateDoc(doc(db, 'rooms', contract.roomId), {
          status: contract.status === 'Terminated' || contract.status === 'Expired' ? 'Empty' : 'Rented',
          currentTenantId: contract.status === 'Terminated' || contract.status === 'Expired' ? null : contract.tenantId,
          currentContractId: contract.status === 'Terminated' || contract.status === 'Expired' ? null : id
        });
      } else if (contract.roomId && contract.tenantId) {
        await updateDoc(doc(db, 'rooms', contract.roomId), {
          status: contract.status === 'Terminated' || contract.status === 'Expired' ? 'Empty' : 'Rented',
          currentTenantId: contract.status === 'Terminated' || contract.status === 'Expired' ? null : contract.tenantId,
          currentContractId: contract.status === 'Terminated' || contract.status === 'Expired' ? null : id
        });
      }
      toastBus.show('Đã cập nhật hợp đồng!');
    } catch (err) { handleFirestoreError(err, 'update', `contracts/${id}`); }
  },
  deleteContract: async (id: string, roomId: string) => {
    try {
      await deleteDoc(doc(db, 'contracts', id));
      await updateDoc(doc(db, 'rooms', roomId), {
        status: 'Empty',
        currentTenantId: null,
        currentContractId: null
      });
      toastBus.show('Đã xóa hợp đồng!');
    } catch (err) { handleFirestoreError(err, 'delete', `contracts/${id}`); }
  },

  // Utility Readings
  subscribeUtilityReadings: (callback: (readings: UtilityReading[]) => void) => {
    return onSnapshot(query(collection(db, 'utilityReadings'), orderBy('year', 'desc'), orderBy('month', 'desc')), (snapshot) => {
      const readings = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as UtilityReading));
      callback(readings);
    }, (err) => handleFirestoreError(err, 'subscribe', 'utilityReadings'));
  },
  addUtilityReading: async (reading: Omit<UtilityReading, 'id'>) => {
    try {
      const ref = await addDoc(collection(db, 'utilityReadings'), reading);
      toastBus.show('Đã chốt số & xuất hóa đơn thành công!');
      return ref;
    } catch (err) { handleFirestoreError(err, 'add', 'utilityReadings'); }
  },
  deleteUtilityReading: async (id: string) => {
    try {
      await deleteDoc(doc(db, 'utilityReadings', id));
      toastBus.show('Đã xóa chỉ số điện nước!');
    } catch (err) { handleFirestoreError(err, 'delete', `utilityReadings/${id}`); }
  },

  // Services
  subscribeServices: (callback: (services: Service[]) => void) => {
    return onSnapshot(collection(db, 'services'), (snapshot) => {
      const services = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Service));
      callback(services);
    }, (err) => handleFirestoreError(err, 'subscribe', 'services'));
  },
  addService: async (service: Omit<Service, 'id'>) => {
    try {
      const ref = await addDoc(collection(db, 'services'), service);
      toastBus.show('Đã thêm dịch vụ mẫu!');
      return ref;
    } catch (err) { handleFirestoreError(err, 'add', 'services'); }
  },
  deleteService: async (id: string) => {
    try {
      await deleteDoc(doc(db, 'services', id));
      toastBus.show('Đã xóa dịch vụ mẫu!');
    } catch (err) { handleFirestoreError(err, 'delete', `services/${id}`); }
  },

  // Invoices
  subscribeInvoices: (callback: (invoices: Invoice[]) => void) => {
    return onSnapshot(query(collection(db, 'invoices'), orderBy('year', 'desc'), orderBy('month', 'desc')), (snapshot) => {
      const invoices = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Invoice));
      callback(invoices);
    }, (err) => handleFirestoreError(err, 'subscribe', 'invoices'));
  },
  addInvoice: async (invoice: Omit<Invoice, 'id'>) => {
    try {
      const docRef = await addDoc(collection(db, 'invoices'), invoice);
      toastBus.show('Đã tạo hóa đơn mới!');
      return docRef.id;
    } catch (err) { handleFirestoreError(err, 'add', 'invoices'); }
  },
  deleteInvoice: async (id: string) => {
    try {
      await deleteDoc(doc(db, 'invoices', id));
      toastBus.show('Đã xóa hóa đơn!');
    } catch (err) { handleFirestoreError(err, 'delete', `invoices/${id}`); }
  },
  updateInvoiceStatus: async (id: string, status: 'Paid' | 'Unpaid') => {
    try {
      await updateDoc(doc(db, 'invoices', id), { status });
      toastBus.show(status === 'Paid' ? 'Đã xác nhận thu tiền hóa đơn!' : 'Đã chuyển hóa đơn về chưa thu!');
    } catch (err) { handleFirestoreError(err, 'update', `invoices/${id}`); }
  },

  // Expenses
  subscribeExpenses: (callback: (expenses: Expense[]) => void) => {
    return onSnapshot(query(collection(db, 'expenses'), orderBy('date', 'desc')), (snapshot) => {
      const expenses = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Expense));
      callback(expenses);
    }, (err) => handleFirestoreError(err, 'subscribe', 'expenses'));
  },
  addExpense: async (expense: Omit<Expense, 'id'>) => {
    try {
      const ref = await addDoc(collection(db, 'expenses'), expense);
      toastBus.show('Đã ghi nhận chi phí phát sinh!');
      return ref;
    } catch (err) { handleFirestoreError(err, 'add', 'expenses'); }
  },
  deleteExpense: async (id: string) => {
    try {
      await deleteDoc(doc(db, 'expenses', id));
      toastBus.show('Đã xóa chi phí!');
    } catch (err) { handleFirestoreError(err, 'delete', `expenses/${id}`); }
  },

  // Stay History (Lịch sử lưu trú ra/vào)
  subscribeStayHistory: (callback: (records: StayRecord[]) => void) => {
    return onSnapshot(query(collection(db, 'stayHistory'), orderBy('createdAt', 'desc')), (snapshot) => {
      const records = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as StayRecord));
      callback(records);
    }, (err) => handleFirestoreError(err, 'subscribe', 'stayHistory'));
  },
  addStayRecord: async (record: Omit<StayRecord, 'id'>) => {
    try {
      const docRef = await addDoc(collection(db, 'stayHistory'), record);
      toastBus.show('Đã lưu lịch sử vào/ra!');
      return docRef.id;
    } catch (err) { handleFirestoreError(err, 'add', 'stayHistory'); }
  },
  updateStayRecord: async (id: string, record: Partial<StayRecord>) => {
    try {
      await updateDoc(doc(db, 'stayHistory', id), record);
      toastBus.show('Đã cập nhật lịch sử lưu trú!');
    } catch (err) { handleFirestoreError(err, 'update', `stayHistory/${id}`); }
  },
  deleteStayRecord: async (id: string) => {
    try {
      await deleteDoc(doc(db, 'stayHistory', id));
      toastBus.show('Đã xóa bản ghi lịch sử!');
    } catch (err) { handleFirestoreError(err, 'delete', `stayHistory/${id}`); }
  },

  // Settings
  subscribeSettings: (callback: (settings: AppSettings) => void) => {
    return onSnapshot(doc(db, 'settings', 'global'), (snapshot) => {
      if (snapshot.exists()) {
        callback(snapshot.data() as AppSettings);
      } else {
        const defaultSettings: AppSettings = { 
          electricityRate: 3500, 
          waterRate: 20000,
          waterCalculationMethod: 'usage',
          bankName: '',
          bankAccountNumber: '',
          bankAccountName: ''
        };
        setDoc(doc(db, 'settings', 'global'), defaultSettings);
        callback(defaultSettings);
      }
    }, (err) => handleFirestoreError(err, 'subscribe', 'settings/global'));
  },
  getSettings: async (): Promise<AppSettings> => {
    try {
      const docRef = doc(db, 'settings', 'global');
      const docSnap = await getDoc(docRef);
      if (docSnap.exists()) {
        return docSnap.data() as AppSettings;
      } else {
        const defaultSettings: AppSettings = { 
          electricityRate: 3500, 
          waterRate: 20000,
          waterCalculationMethod: 'usage',
          bankName: '',
          bankAccountNumber: '',
          bankAccountName: ''
        };
        await setDoc(docRef, defaultSettings);
        return defaultSettings;
      }
    } catch (err) { 
      handleFirestoreError(err, 'get', 'settings/global');
      return { 
        electricityRate: 3500, 
        waterRate: 20000,
        waterCalculationMethod: 'usage'
      };
    }
  },
  updateSettings: async (settings: AppSettings) => {
    try {
      await setDoc(doc(db, 'settings', 'global'), settings);
      toastBus.show('Đã lưu cài đặt chung thành công!');
    } catch (err) { handleFirestoreError(err, 'update', 'settings/global'); }
  },

  // Sync Global Settings to ALL Rooms (with selective options for electricity, water, services)
  syncGlobalToAllRooms: async (settings: AppSettings, servicesList: Service[], options?: SyncOptions) => {
    try {
      const roomDocs = await getDocs(collection(db, 'rooms'));
      const batch = writeBatch(db);

      const doElectricity = options ? options.syncElectricity ?? true : true;
      const doWater = options ? options.syncWater ?? true : true;
      const doServices = options ? options.syncServices ?? false : true;

      roomDocs.forEach((roomDoc) => {
        const roomData = roomDoc.data() as Room;
        const updatePayload: Record<string, any> = {};

        if (doElectricity) {
          updatePayload.electricityRate = settings.electricityRate ?? 3500;
        }

        if (doWater) {
          updatePayload.waterRate = settings.waterRate ?? 20000;
          updatePayload.waterCalculationMethod = settings.waterCalculationMethod || 'usage';
        }

        if (doServices) {
          let updatedServices = roomData.services || [];
          if (updatedServices.length > 0) {
            updatedServices = updatedServices.map(s => {
              const sameNameTemplates = servicesList.filter(ts => ts.name === s.name);
              const matchedTemplate =
                (s.id ? servicesList.find(ts => ts.id === s.id) : undefined) ||
                servicesList.find(ts => ts.name === s.name && ts.price === s.price && ts.unit === s.unit) ||
                (sameNameTemplates.length === 1 ? sameNameTemplates[0] : undefined);

              if (matchedTemplate) {
                return {
                  ...(matchedTemplate.id ? { id: matchedTemplate.id } : {}),
                  name: matchedTemplate.name,
                  price: matchedTemplate.price,
                  unit: matchedTemplate.unit
                };
              }
              return s;
            });
          } else {
            // Apply global template services
            updatedServices = servicesList.map(s => ({
              ...(s.id ? { id: s.id } : {}),
              name: s.name,
              price: s.price,
              unit: s.unit
            }));
          }
          updatePayload.services = updatedServices;
        }

        if (Object.keys(updatePayload).length > 0) {
          batch.update(roomDoc.ref, updatePayload);
        }
      });

      await batch.commit();
      toastBus.show('Đã đồng bộ biểu giá sang tất cả các phòng!');
    } catch (err) {
      handleFirestoreError(err, 'syncGlobalToAllRooms', 'rooms');
    }
  }
};
