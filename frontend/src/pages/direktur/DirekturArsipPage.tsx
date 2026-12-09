import React from 'react';
import { ArchiveWorkspace } from '../../components/common/ArchiveWorkspace';

export const DirekturArsipPage: React.FC = () => {
  return <ArchiveWorkspace allowCreate={false} allowDelete={false} allowEditLocation={false} />;
};
