import { useState, useEffect } from 'react'
import {
  Card, Table, Button, Form, Input, Modal,
  Popconfirm, message, Typography, Space
} from 'antd'
import { PlusOutlined, EditOutlined, DeleteOutlined, SaveOutlined } from '@ant-design/icons'
import { api } from '../services/api'

const { Title } = Typography

export default function Personal() {
  const [lista,    setLista]    = useState([])
  const [loading,  setLoading]  = useState(false)
  const [saving,   setSaving]   = useState(false)
  const [modal,    setModal]    = useState(false)
  const [editando, setEditando] = useState(null)   // null = nuevo, objeto = editar
  const [form]                  = Form.useForm()

  useEffect(() => { cargar() }, [])

  async function cargar() {
    setLoading(true)
    try {
      const data = await api.getPersonal()
      setLista(data || [])
    } catch {
      message.error('Error al cargar administradores')
    } finally {
      setLoading(false)
    }
  }

  function abrirNuevo() {
    setEditando(null)
    form.resetFields()
    setModal(true)
  }

  function abrirEditar(row) {
    setEditando(row)
    form.setFieldsValue({ nombre: row.nombre, cargo: row.cargo })
    setModal(true)
  }

  async function guardar() {
    let values
    try { values = await form.validateFields() } catch { return }
    setSaving(true)
    try {
      if (editando) {
        await api.updatePersonal({ id: editando.id, ...values })
        message.success('Administrador actualizado')
      } else {
        await api.savePersonal(values)
        message.success('Administrador agregado')
      }
      setModal(false)
      await cargar()
    } catch (e) {
      message.error(e.message || 'Error al guardar')
    } finally {
      setSaving(false)
    }
  }

  async function eliminar(id) {
    try {
      await api.deletePersonal({ id })
      message.success('Administrador eliminado')
      await cargar()
    } catch (e) {
      message.error(e.message || 'Error al eliminar')
    }
  }

  const columns = [
    { title: 'ID',     dataIndex: 'id',     key: 'id',     width: 70 },
    { title: 'Nombre', dataIndex: 'nombre', key: 'nombre' },
    { title: 'Cargo',  dataIndex: 'cargo',  key: 'cargo'  },
    {
      title: 'Acciones',
      key: 'acciones',
      width: 120,
      render: (_, row) => (
        <Space>
          <Button
            size="small"
            icon={<EditOutlined />}
            onClick={() => abrirEditar(row)}
          />
          <Popconfirm
            title="¿Eliminar este administrador?"
            okText="Sí, eliminar"
            cancelText="Cancelar"
            onConfirm={() => eliminar(row.id)}
          >
            <Button size="small" danger icon={<DeleteOutlined />} />
          </Popconfirm>
        </Space>
      ),
    },
  ]

  return (
    <div style={{ padding: '20px 16px', maxWidth: 700, margin: '0 auto' }}>
      <Card
        title={<Title level={5} style={{ margin: 0, color: '#1a5c2a' }}>👤 Administradores</Title>}
        extra={
          <Button type="primary" icon={<PlusOutlined />} onClick={abrirNuevo}>
            Nuevo
          </Button>
        }
      >
        <Table
          rowKey="id"
          dataSource={lista}
          columns={columns}
          loading={loading}
          size="small"
          pagination={false}
        />
      </Card>

      <Modal
        title={editando ? 'Editar administrador' : 'Nuevo administrador'}
        open={modal}
        onCancel={() => setModal(false)}
        footer={[
          <Button key="cancel" onClick={() => setModal(false)}>Cancelar</Button>,
          <Button key="save" type="primary" icon={<SaveOutlined />} loading={saving} onClick={guardar}>
            Guardar
          </Button>,
        ]}
        destroyOnClose
      >
        <Form form={form} layout="vertical" style={{ marginTop: 12 }}>
          <Form.Item
            name="nombre"
            label="Nombre"
            rules={[{ required: true, message: 'Nombre requerido' }]}
          >
            <Input placeholder="Nombre completo" maxLength={80} />
          </Form.Item>
          <Form.Item
            name="cargo"
            label="Cargo"
            rules={[{ required: true, message: 'Cargo requerido' }]}
          >
            <Input placeholder="Ej: Administrador, Tesorero..." maxLength={60} />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  )
}
