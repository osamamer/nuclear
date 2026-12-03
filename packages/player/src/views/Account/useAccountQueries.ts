import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { accountApi } from '../../services/sync/accountService';
import { useAccountStore } from '../../stores/accountStore';

export const useAccountDetails = () => {
  const userId = useAccountStore((state) => state.session?.userId);
  const lastSyncedAt = useAccountStore((state) => state.lastSyncedAt);
  return useQuery({
    queryKey: ['account', 'details', userId, lastSyncedAt],
    queryFn: () => accountApi().account(),
    enabled: Boolean(userId),
    placeholderData: (previous) => previous,
    retry: false,
  });
};

export const useAccountTaste = () => {
  const userId = useAccountStore((state) => state.session?.userId);
  const lastSyncedAt = useAccountStore((state) => state.lastSyncedAt);
  return useQuery({
    queryKey: ['account', 'taste', userId, lastSyncedAt],
    queryFn: () => accountApi().taste(),
    enabled: Boolean(userId),
    placeholderData: (previous) => previous,
    retry: false,
  });
};

export const useRemoveDevice = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (deviceId: string) => accountApi().removeDevice(deviceId),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: ['account', 'details'] }),
  });
};
