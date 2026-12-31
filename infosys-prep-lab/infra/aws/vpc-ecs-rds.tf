# AWS Reference Architecture Blueprint (Terraform)
# VPC (2 AZs) -> Public Subnets (ALB + NAT) -> Private App Subnets (ECS Fargate Node.js)
#             -> Private Data Subnets (RDS PostgreSQL Multi-AZ + ElastiCache Redis)

terraform {
  required_version = ">= 1.7.0"
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.0"
    }
  }
}

provider "aws" {
  region = var.aws_region
}

variable "aws_region" {
  type    = string
  default = "ap-south-1" # Mumbai
}

variable "project" {
  type    = string
  default = "senior-backend-ref"
}

# 1. VPC with DNS enabled (required for VPC endpoints & RDS hostnames)
resource "aws_vpc" "main" {
  cidr_block           = "10.20.0.0/16"
  enable_dns_support   = true
  enable_dns_hostnames = true
  tags = { Name = "${var.project}-vpc" }
}

# 2. Subnets split across 2 Availability Zones (3-tier isolation)
#    Public (ALB, NAT) | Private App (ECS Fargate / EKS) | Private Data (RDS, ElastiCache)
resource "aws_subnet" "public" {
  count                   = 2
  vpc_id                  = aws_vpc.main.id
  cidr_block              = cidrsubnet("10.20.0.0/16", 8, count.index) # 10.20.0.0/24, 10.20.1.0/24
  availability_zone       = ["ap-south-1a", "ap-south-1b"][count.index]
  map_public_ip_on_launch = false
  tags = { Name = "${var.project}-public-${count.index}" }
}

resource "aws_subnet" "private_app" {
  count             = 2
  vpc_id            = aws_vpc.main.id
  cidr_block        = cidrsubnet("10.20.0.0/16", 8, 10 + count.index) # 10.20.10.0/24, 10.20.11.0/24
  availability_zone = ["ap-south-1a", "ap-south-1b"][count.index]
  tags = { Name = "${var.project}-private-app-${count.index}" }
}

resource "aws_subnet" "private_data" {
  count             = 2
  vpc_id            = aws_vpc.main.id
  cidr_block        = cidrsubnet("10.20.0.0/16", 8, 20 + count.index) # 10.20.20.0/24, 10.20.21.0/24
  availability_zone = ["ap-south-1a", "ap-south-1b"][count.index]
  tags = { Name = "${var.project}-private-data-${count.index}" }
}

# 3. Least-Privilege Security Group Chaining (SG -> SG, NOT wide CIDRs!)
resource "aws_security_group" "alb_sg" {
  name   = "${var.project}-alb-sg"
  vpc_id = aws_vpc.main.id
  ingress {
    from_port   = 443
    to_port     = 443
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"]
  }
  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }
}

resource "aws_security_group" "ecs_sg" {
  name   = "${var.project}-ecs-sg"
  vpc_id = aws_vpc.main.id
  ingress {
    from_port       = 3000
    to_port         = 3000
    protocol        = "tcp"
    security_groups = [aws_security_group.alb_sg.id] # ONLY ALB can talk to ECS!
  }
  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }
}

resource "aws_security_group" "db_sg" {
  name   = "${var.project}-rds-sg"
  vpc_id = aws_vpc.main.id
  ingress {
    from_port       = 5432
    to_port         = 5432
    protocol        = "tcp"
    security_groups = [aws_security_group.ecs_sg.id] # ONLY ECS tasks can reach Postgres!
  }
}

# 4. S3 Gateway VPC Endpoint (Free! Saves huge NAT Gateway data transfer charges!)
resource "aws_vpc_endpoint" "s3" {
  vpc_id            = aws_vpc.main.id
  service_name      = "com.amazonaws.${var.aws_region}.s3"
  vpc_endpoint_type = "Gateway"
}

# 5. RDS PostgreSQL Multi-AZ (Synchronous standby for High Availability — NOT read scaling!)
resource "aws_db_subnet_group" "data" {
  name       = "${var.project}-db-subnets"
  subnet_ids = aws_subnet.private_data[*].id
}

resource "aws_db_instance" "postgres" {
  identifier              = "${var.project}-pg"
  engine                  = "postgres"
  engine_version          = "16.4"
  instance_class          = "db.t4g.medium"
  allocated_storage       = 50
  max_allocated_storage   = 200 # Storage autoscaling
  storage_encrypted       = true
  multi_az                = true # Automatic failover ~60-120s
  publicly_accessible     = false
  db_subnet_group_name    = aws_db_subnet_group.data.name
  vpc_security_group_ids  = [aws_security_group.db_sg.id]
  backup_retention_period = 14
  deletion_protection     = true
  username                = "appadmin"
  manage_master_user_password = true # Rotated automatically in AWS Secrets Manager!
}

# 6. SQS Main Queue + Dead Letter Queue (DLQ) for Async Order / AI Jobs
resource "aws_sqs_queue" "orders_dlq" {
  name                      = "${var.project}-orders-dlq"
  message_retention_seconds = 1209600 # 14 days for inspection & replay
}

resource "aws_sqs_queue" "orders_queue" {
  name                       = "${var.project}-orders-queue"
  visibility_timeout_seconds = 90    # >= 6x consumer p99 processing time!
  receive_wait_time_seconds  = 20    # Long polling cuts empty-receive cost & latency
  redrive_policy = jsonencode({
    deadLetterTargetArn = aws_sqs_queue.orders_dlq.arn
    maxReceiveCount     = 5
  })
}
